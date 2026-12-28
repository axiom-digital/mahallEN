"""Tests for Faz 3 authentication, profile persistence, demo accounts, and MahallEN Plus gating."""


def _place_id(client, query: str) -> str:
    res = client.get("/api/v1/places/search", params={"q": query})
    assert res.status_code == 200
    return res.json()["results"][0]["id"]


def test_register_login_me_and_logout_flow(client):
    reg = client.post(
        "/api/v1/auth/register",
        json={"name": "Osman Kalkan", "email": "osman@example.com", "password": "secret123"},
    )
    assert reg.status_code == 201
    token = reg.json()["token"]
    assert reg.json()["user"]["plan"] == "free"
    assert reg.json()["user"]["free_trials_remaining"] == 1

    # Duplicate email rejected
    dup = client.post(
        "/api/v1/auth/register",
        json={"name": "Tekrar", "email": "OSMAN@example.com", "password": "secret123"},
    )
    assert dup.status_code == 409

    # Wrong password rejected
    bad = client.post(
        "/api/v1/auth/login",
        json={"email": "osman@example.com", "password": "wrong"},
    )
    assert bad.status_code == 401

    # Me works with bearer token
    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["user"]["email"] == "osman@example.com"

    # Logout revokes token
    out = client.post("/api/v1/auth/logout", headers={"Authorization": f"Bearer {token}"})
    assert out.status_code == 200
    me_after = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me_after.status_code == 401


def test_profile_persists_in_database_and_can_be_cleared(client):
    demo = client.post("/api/v1/auth/demo", json={"tier": "free", "reset_trial": True})
    assert demo.status_code == 200
    headers = {"Authorization": f"Bearer {demo.json()['token']}"}

    saved = client.put(
        "/api/v1/me/profile",
        headers=headers,
        json={
            "label": "Köpekli Profil",
            "household": "couple",
            "pets": ["dog"],
            "commute_mode": "remote_hybrid",
            "housing": {"room_type": "2+1", "budget_sensitivity": "flexible_quality"},
            "atmosphere": "quiet",
        },
    )
    assert saved.status_code == 200
    assert saved.json()["user"]["personal_profile"]["label"] == "Köpekli Profil"

    me = client.get("/api/v1/auth/me", headers=headers)
    assert me.json()["user"]["personal_profile"]["pets"] == ["dog"]

    cleared = client.delete("/api/v1/me/profile", headers=headers)
    assert cleared.status_code == 200
    assert cleared.json()["user"]["personal_profile"] is None


def test_guest_free_trial_and_plus_upgrade_gating(client):
    pid1 = _place_id(client, "Kötekli")
    pid2 = _place_id(client, "Emirbeyazıt")
    profile = {"household": "solo", "pets": ["dog"], "commute_mode": "remote_hybrid"}

    # 1. Guest is blocked on M5 personalized endpoint with 401 auth_required
    guest = client.post(f"/api/v1/places/{pid1}/personalized", json=profile)
    assert guest.status_code == 401
    assert guest.json()["detail"]["code"] == "auth_required"

    # 2. Free user logs in via Demo Free (1 trial neighborhood)
    free_login = client.post("/api/v1/auth/demo", json={"tier": "free", "reset_trial": True})
    assert free_login.status_code == 200
    headers = {"Authorization": f"Bearer {free_login.json()['token']}"}

    # 3. 1st neighborhood succeeds (consumes trial)
    first = client.post(f"/api/v1/places/{pid1}/personalized", headers=headers, json=profile)
    assert first.status_code == 200
    assert first.json()["access"]["mode"] == "trial"
    assert first.json()["access"]["free_trials_remaining"] == 0

    # 4. Re-opening the SAME 1st neighborhood remains allowed
    repeat = client.post(f"/api/v1/places/{pid1}/personalized", headers=headers, json=profile)
    assert repeat.status_code == 200

    # 5. 2nd neighborhood returns 403 plus_required
    second = client.post(f"/api/v1/places/{pid2}/personalized", headers=headers, json=profile)
    assert second.status_code == 403
    assert second.json()["detail"]["code"] == "plus_required"

    # 6. Simulated upgrade to MahallEN Plus immediately unlocks 2nd neighborhood
    up = client.post("/api/v1/me/plan", headers=headers, json={"plan": "plus"})
    assert up.status_code == 200
    assert up.json()["user"]["plan"] == "plus"

    unlocked = client.post(f"/api/v1/places/{pid2}/personalized", headers=headers, json=profile)
    assert unlocked.status_code == 200
    assert unlocked.json()["access"]["mode"] == "full"


def test_demo_plus_account_comes_with_ready_profile_and_unlimited_access(client):
    res = client.post("/api/v1/auth/demo", json={"tier": "plus"})
    assert res.status_code == 200
    body = res.json()
    assert body["user"]["plan"] == "plus"
    assert body["user"]["is_demo"] is True
    assert body["user"]["personal_profile"]["pets"] == ["dog"]
