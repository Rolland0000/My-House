#![cfg(feature = "integration")]
//! Contact-page messages: the per-address and per-client caps.

use std::net::{Ipv4Addr, SocketAddr, SocketAddrV4};

use axum::http::StatusCode;
use serde_json::{json, Value};
use sqlx::PgPool;

use crate::harness::app::TestResponse;
use crate::harness::{TestApp, TestRequest};

/// A client other than the harness default peer (TEST-NET-2).
const OTHER_PEER: SocketAddr =
    SocketAddr::V4(SocketAddrV4::new(Ipv4Addr::new(198, 51, 100, 20), 40_000));

fn message_body(email: &str) -> Value {
    json!({
        "name": "Awa",
        "email": email,
        "message": "I need some help with my listing.",
    })
}

async fn send_message(app: &TestApp, email: &str) -> TestResponse {
    app.send(TestRequest::post("/api/v1/contact/messages").json(message_body(email)))
        .await
}

fn error_code(response: &TestResponse) -> &str {
    response.body["error"]["code"].as_str().unwrap_or_default()
}

#[sqlx::test]
async fn a_second_message_from_the_same_address_is_refused(pool: PgPool) {
    let app = TestApp::new(pool);

    let first = send_message(&app, "awa@test.myhouse.app").await;
    let second = send_message(&app, "AWA@test.myhouse.app").await;

    assert_eq!(first.status, StatusCode::OK);
    assert_eq!(second.status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(error_code(&second), "RATE_LIMITED");
}

#[sqlx::test]
async fn messages_are_capped_per_client_whatever_the_address(pool: PgPool) {
    let app = TestApp::new(pool);
    for number in 0..app.config().rate_limit.contact_messages_per_ip_per_hour {
        let sent = send_message(&app, &format!("sender-{number}@test.myhouse.app")).await;
        assert_eq!(sent.status, StatusCode::OK, "message {number}");
    }

    let capped = send_message(&app, "one-more@test.myhouse.app").await;
    assert_eq!(capped.status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(error_code(&capped), "RATE_LIMITED");

    let other_client = app
        .send_from(
            OTHER_PEER,
            TestRequest::post("/api/v1/contact/messages")
                .json(message_body("one-more@test.myhouse.app")),
        )
        .await;
    assert_eq!(other_client.status, StatusCode::OK);
}
