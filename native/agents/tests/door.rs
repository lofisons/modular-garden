//! The door over a real socket.
use garden_agents::door;
use serde_json::{Value, json};
use std::{
    io::{Read, Write},
    net::TcpStream,
    sync::Arc,
};
fn knock(port: &str, text: &str) -> String {
    let mut s = TcpStream::connect(format!("127.0.0.1:{port}")).unwrap();
    s.write_all(text.as_bytes()).unwrap();
    s.shutdown(std::net::Shutdown::Write).unwrap();
    let mut out = String::new();
    let _ = s.read_to_string(&mut out);
    out
}
#[test]
fn door() {
    let url = door::open(
        0,
        Arc::new(|name: &str, args: &Value| match name {
            "plan" => Err("no".into()),
            _ => Ok(json!({"tool": name, "args": args})),
        }),
    )
    .unwrap();
    let port = url.trim_start_matches("http://127.0.0.1:").trim_end_matches("/mcp");
    let post = |head: &str, body: &str| {
        knock(port, &format!("POST /mcp HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\n{head}Content-Length: {}\r\n\r\n{body}", body.len()))
    };
    let kind = "Content-Type: application/json; charset=utf-8\r\n";
    let hello = r#"{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18"}}"#;
    let out = post(kind, hello);
    assert!(out.starts_with("HTTP/1.1 200") && out.contains("\"2025-06-18\"") && out.contains("modular-garden"), "{out}");
    assert!(post(kind, r#"{"jsonrpc":"2.0","method":"notifications/initialized"}"#).starts_with("HTTP/1.1 202"));
    assert!(post(kind, r#"{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"plan"}}"#).contains("\"isError\":true"));
    assert!(post(kind, r#"{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"rm"}}"#).contains("-32602"));
    assert!(post(kind, "{").starts_with("HTTP/1.1 400"));
    assert!(post("Content-Type: text/plain\r\n", hello).starts_with("HTTP/1.1 415"));
    // A page of the web, another name for this computer, a body with no end.
    assert!(post(&format!("{kind}Origin: http://127.0.0.1:{port}\r\n"), hello).starts_with("HTTP/1.1 403"));
    assert!(knock(port, "POST /mcp HTTP/1.1\r\nHost: evil.example\r\n\r\n").starts_with("HTTP/1.1 403"));
    assert!(knock(port, &format!("POST /mcp HTTP/1.1\r\nHost: localhost:{port}\r\n{kind}Content-Length: 99999999\r\n\r\n")).starts_with("HTTP/1.1 413"));
    assert!(knock(port, &format!("GET /mcp HTTP/1.1\r\nHost: localhost:{port}\r\n\r\n")).starts_with("HTTP/1.1 405"));
    let chunks = format!("POST /mcp HTTP/1.1\r\nHost: localhost:{port}\r\n{kind}Transfer-Encoding: chunked\r\n\r\n{:x}\r\n{hello}\r\n0\r\n\r\n", hello.len());
    assert!(knock(port, &chunks).starts_with("HTTP/1.1 200"));
}
