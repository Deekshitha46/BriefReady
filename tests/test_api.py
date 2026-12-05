from backend import create_app


def test_health():
    app = create_app({"TESTING": True, "GEMINI_API_KEY": ""})
    response = app.test_client().get("/api/health")
    assert response.status_code == 200
    assert response.get_json()["status"] == "ok"


def test_extract_works_in_fallback_mode():
    app = create_app({"TESTING": True, "GEMINI_API_KEY": ""})
    response = app.test_client().post(
        "/api/extract",
        json={"text": "Build a modern website quickly with a simple checkout."},
    )
    assert response.status_code == 200
    data = response.get_json()
    assert data["fallback_mode"] is True
    assert data["confirmed"]
    assert data["unclear"]
    assert data["missing_decision"]
    assert data["questions"]


def test_merge_resolves_reply():
    app = create_app({"TESTING": True})
    response = app.test_client().post(
        "/api/merge",
        json={
            "v1_brief": {
                "confirmed": [],
                "unclear": [],
                "missing_decision": [
                    {"category": "pages", "prompt": "How many pages?"},
                ],
            },
            "client_reply": "We need 5 pages.",
        },
    )
    assert response.status_code == 200
    data = response.get_json()
    assert data["v2_brief"]["missing_decision"] == []
    assert data["v2_brief"]["confirmed"][0]["quote"] == "We need 5 pages."
    assert data["diff"]
