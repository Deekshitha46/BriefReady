from backend import create_app


def test_health():
    app = create_app({"TESTING": True, "GEMINI_API_KEY": ""})
    response = app.test_client().get("/api/health")
    assert response.status_code == 200
    assert response.get_json()["status"] == "ok"


def test_fallback_does_not_confirm_a_sentence_with_vague_wording(monkeypatch):
    def unavailable(_source):
        raise RuntimeError("model unavailable")

    monkeypatch.setattr("backend.routes.extract._llm_extract", unavailable)
    app = create_app({"TESTING": True, "GEMINI_API_KEY": ""})
    response = app.test_client().post(
        "/api/extract",
        json={"text": "Build a modern website quickly with a simple checkout."},
    )
    assert response.status_code == 200
    data = response.get_json()
    assert data["fallback_mode"] is True
    assert data["confirmed"] == []
    assert {item["quote"] for item in data["unclear"]} >= {
        "modern",
        "quickly",
        "simple",
    }
    assert data["missing_decision"]
    assert data["questions"]
    assert data["highlights"]["green"] == []


def test_fallback_confirms_only_exact_non_vague_source_sentence(monkeypatch):
    monkeypatch.setattr(
        "backend.routes.extract._llm_extract",
        lambda _source: (_ for _ in ()).throw(RuntimeError("model unavailable")),
    )
    app = create_app({"TESTING": True, "GEMINI_API_KEY": ""})
    response = app.test_client().post(
        "/api/extract",
        json={"text": "Build a 5 page website."},
    )
    data = response.get_json()
    assert data["confirmed"] == [{
        "quote": "Build a 5 page website.",
        "reason": "Exact source wording (offline fallback)",
        "source": "request",
    }]
    assert data["highlights"]["green"] == [[0, 23]]


def test_fallback_recognizes_full_month_deadline(monkeypatch):
    monkeypatch.setattr(
        "backend.routes.extract._llm_extract",
        lambda _source: (_ for _ in ()).throw(RuntimeError("model unavailable")),
    )
    app = create_app({"TESTING": True, "GEMINI_API_KEY": ""})
    response = app.test_client().post(
        "/api/extract",
        json={"text": "Deliver the first draft by 20 January 2027."},
    )
    data = response.get_json()
    assert not any(item["category"] == "deadline" for item in data["missing_decision"])


def test_unverifiable_model_quote_is_downgraded(monkeypatch):
    monkeypatch.setattr(
        "backend.routes.extract._llm_extract",
        lambda _source: {
            "confirmed": [{"quote": "A multi-page online store", "reason": "The client asked for it"}],
            "unclear": [],
            "questions": [],
        },
    )
    app = create_app({"TESTING": True, "GEMINI_API_KEY": ""})
    response = app.test_client().post(
        "/api/extract",
        json={"text": "Build a website."},
    )
    data = response.get_json()
    assert data["confirmed"] == []
    assert data["unclear"] == [{
        "quote": "",
        "candidate": "A multi-page online store",
        "reason": "This model suggestion is not an exact quote from the request.",
    }]
    assert data["fallback_mode"] is False


def test_confirmed_quote_overlapping_unclear_word_is_not_green(monkeypatch):
    monkeypatch.setattr(
        "backend.routes.extract._llm_extract",
        lambda _source: {
            "confirmed": [{"quote": "modern website", "reason": "The client requested a website"}],
            "unclear": [{"quote": "modern", "reason": "Vague style"}],
            "questions": [],
        },
    )
    app = create_app({"TESTING": True, "GEMINI_API_KEY": ""})
    response = app.test_client().post(
        "/api/extract",
        json={"text": "Build a modern website."},
    )
    data = response.get_json()
    assert data["confirmed"] == []
    assert data["highlights"]["green"] == []
    assert data["highlights"]["amber"]


def test_merge_suggests_reply_resolution_then_requires_approval():
    app = create_app({"TESTING": True})
    client = app.test_client()
    brief = {
        "confirmed": [],
        "unclear": [],
        "missing_decision": [
            {"category": "pages", "prompt": "How many pages?"},
        ],
        "questions": [{"priority": 1, "question": "How many pages?"}],
    }
    response = client.post(
        "/api/merge",
        json={
            "v1_brief": brief,
            "client_reply": "We need 5 pages.",
        },
    )
    assert response.status_code == 200
    data = response.get_json()
    assert data["v2_brief"] == brief
    assert data["suggestions"] == [{
        "category": "pages",
        "prompt": "How many pages?",
        "quote": "We need 5 pages.",
    }]
    assert data["diff"] == []

    response = client.post(
        "/api/merge",
        json={
            "v1_brief": brief,
            "client_reply": "We need 5 pages.",
            "approved_categories": ["pages"],
        },
    )
    data = response.get_json()
    assert data["v2_brief"]["missing_decision"] == []
    assert data["v2_brief"]["confirmed"][0]["quote"] == "We need 5 pages."
    assert data["v2_brief"]["confirmed"][0]["source"] == "client_reply"
    assert data["v2_brief"]["questions"] == []
    assert data["diff"]


def test_merge_does_not_confirm_keyword_match_without_approval():
    app = create_app({"TESTING": True})
    response = app.test_client().post(
        "/api/merge",
        json={
            "v1_brief": {
                "confirmed": [],
                "unclear": [],
                "missing_decision": [{"category": "features", "prompt": "Which features?"}],
            },
            "client_reply": "We do not want a payment integration.",
            "approved_categories": [],
        },
    )
    data = response.get_json()
    assert data["v2_brief"]["confirmed"] == []
    assert data["v2_brief"]["missing_decision"] == [
        {"category": "features", "prompt": "Which features?"},
    ]


def test_merge_rejects_malformed_brief():
    app = create_app({"TESTING": True})
    response = app.test_client().post(
        "/api/merge",
        json={
            "v1_brief": {"missing_decision": "pages"},
            "client_reply": "We need 5 pages.",
        },
    )
    assert response.status_code == 400
    assert "missing_decision" in response.get_json()["error"]
