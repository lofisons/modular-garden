//! A door for the agents of this computer: the Model Context Protocol over
//! HTTP at /mcp. It listens on 127.0.0.1 and nothing else. A web page cannot
//! knock: the Host must be ours and an Origin is refused.
use crate::tools;
use serde_json::{Value, json};
use std::{
    io::{BufRead, BufReader, Read, Write},
    net::{Ipv4Addr, TcpListener, TcpStream},
    sync::{
        Arc,
        atomic::{AtomicUsize, Ordering},
    },
    thread,
    time::Duration,
};

pub const PORT: u16 = 47822;
const VERSIONS: [&str; 4] = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const BODY: usize = 1024 * 1024;
const HEAD: u64 = 16 * 1024;
const LINES: usize = 32;

/// Calls a tool of the garden. It may take as long as a wait does.
pub type Ask = dyn Fn(&str, &Value) -> Result<Value, String> + Send + Sync;

/// Opens the first free port from `port` on and answers its address.
pub fn open(port: u16, ask: Arc<Ask>) -> std::io::Result<String> {
    let mut found = TcpListener::bind((Ipv4Addr::LOCALHOST, port));
    for next in 1..=10 {
        match &found {
            Err(e) if e.kind() == std::io::ErrorKind::AddrInUse => {
                found = TcpListener::bind((Ipv4Addr::LOCALHOST, port + next))
            }
            _ => break,
        }
    }
    let door = found?;
    let at = door.local_addr()?.port();
    let busy = Arc::new(AtomicUsize::new(0));
    thread::Builder::new().name("door".into()).spawn(move || {
        for line in door.incoming() {
            let Ok(line) = line else {
                thread::sleep(Duration::from_millis(50));
                continue;
            };
            if busy.fetch_add(1, Ordering::SeqCst) >= LINES {
                busy.fetch_sub(1, Ordering::SeqCst);
                continue;
            }
            let (ask, mine) = (ask.clone(), busy.clone());
            let spawned = thread::Builder::new().name("agent".into()).spawn(move || {
                let _seat = Seat(mine);
                let _ = serve(line, at, &*ask);
            });
            if spawned.is_err() {
                busy.fetch_sub(1, Ordering::SeqCst);
            }
        }
    })?;
    Ok(format!("http://127.0.0.1:{at}/mcp"))
}
struct Seat(Arc<AtomicUsize>);
impl Drop for Seat {
    fn drop(&mut self) {
        self.0.fetch_sub(1, Ordering::SeqCst);
    }
}
struct Request {
    method: String,
    path: String,
    head: Vec<(String, String)>,
}
impl Request {
    fn get(&self, key: &str) -> Option<&str> {
        self.head.iter().find(|h| h.0 == key).map(|h| h.1.as_str())
    }
}
fn bad<T>() -> std::io::Result<T> {
    Err(std::io::ErrorKind::InvalidData.into())
}
fn read(from: &mut BufReader<TcpStream>) -> std::io::Result<Option<Request>> {
    let mut from = from.take(HEAD);
    let mut line = String::new();
    if from.read_line(&mut line)? == 0 {
        return Ok(None);
    }
    let mut words = line.split_whitespace();
    let (Some(method), Some(path)) = (words.next(), words.next()) else { return bad() };
    let (method, path) = (method.to_owned(), path.split('?').next().unwrap_or("").to_owned());
    let mut head = vec![];
    loop {
        line.clear();
        // The end of what we are willing to read is not the end of a head.
        if from.read_line(&mut line)? == 0 {
            return bad();
        }
        let l = line.trim_end();
        if l.is_empty() {
            return Ok(Some(Request { method, path, head }));
        }
        let Some((k, v)) = l.split_once(':') else { return bad() };
        head.push((k.trim().to_ascii_lowercase(), v.trim().to_owned()))
    }
}
fn body(from: &mut BufReader<TcpStream>, r: &Request) -> std::io::Result<Vec<u8>> {
    if !r.get("transfer-encoding").is_some_and(|t| t.eq_ignore_ascii_case("chunked")) {
        let size = r.get("content-length").unwrap_or("0").parse().unwrap_or(usize::MAX);
        if size > BODY {
            return bad();
        }
        let mut all = vec![0; size];
        from.read_exact(&mut all)?;
        return Ok(all);
    }
    let mut all = vec![];
    loop {
        let mut line = String::new();
        from.take(64).read_line(&mut line)?;
        let size = line.trim().split(';').next().unwrap_or("");
        let Ok(size) = usize::from_str_radix(size, 16) else { return bad() };
        if size > BODY - all.len() {
            return bad();
        }
        let start = all.len();
        all.resize(start + size + 2, 0);
        from.read_exact(&mut all[start..])?;
        all.truncate(start + size);
        if size == 0 {
            return Ok(all);
        }
    }
}
fn answer(to: &mut TcpStream, status: &str, more: &str, value: Option<&Value>) -> std::io::Result<()> {
    let text = value.map(Value::to_string).unwrap_or_default();
    let kind = if value.is_some() { "Content-Type: application/json\r\n" } else { "" };
    let head = format!(
        "HTTP/1.1 {status}\r\nCache-Control: no-store\r\nContent-Length: {}\r\n{kind}{more}\r\n",
        text.len()
    );
    to.write_all((head + &text).as_bytes())
}
fn serve(line: TcpStream, port: u16, ask: &Ask) -> std::io::Result<()> {
    line.set_read_timeout(Some(Duration::from_secs(30)))?;
    line.set_write_timeout(Some(Duration::from_secs(10)))?;
    line.set_nodelay(true)?;
    let mut to = line.try_clone()?;
    let mut from = BufReader::new(line);
    let ours = [format!("127.0.0.1:{port}"), format!("localhost:{port}")];
    while let Some(r) = read(&mut from)? {
        const CLOSE: &str = "Connection: close\r\n";
        let host = r.get("host").unwrap_or("").to_ascii_lowercase();
        if !ours.contains(&host) || r.get("origin").is_some() {
            return answer(&mut to, "403 Forbidden", CLOSE, None);
        }
        if r.path != "/mcp" {
            return answer(&mut to, "404 Not Found", CLOSE, None);
        }
        if r.get("expect").is_some_and(|e| e.eq_ignore_ascii_case("100-continue")) {
            to.write_all(b"HTTP/1.1 100 Continue\r\n\r\n")?
        }
        if r.method == "DELETE" {
            return answer(&mut to, "200 OK", CLOSE, None);
        }
        if r.method != "POST" {
            return answer(&mut to, "405 Method Not Allowed", "Allow: POST\r\nConnection: close\r\n", None);
        }
        let kind = r.get("content-type").unwrap_or("").to_ascii_lowercase();
        if kind.split(';').next().unwrap_or("").trim() != "application/json" {
            return answer(&mut to, "415 Unsupported Media Type", CLOSE, None);
        }
        let Ok(bytes) = body(&mut from, &r) else {
            return answer(&mut to, "413 Content Too Large", CLOSE, None);
        };
        match serde_json::from_slice(&bytes) {
            Err(_) => {
                let e = json!({"jsonrpc": "2.0", "id": null, "error": {"code": -32700, "message": "Not JSON"}});
                answer(&mut to, "400 Bad Request", "", Some(&e))?
            }
            Ok(message) => match rpc(&message, ask) {
                Some(v) => answer(&mut to, "200 OK", "", Some(&v))?,
                None => answer(&mut to, "202 Accepted", "", None)?,
            },
        }
        if r.get("connection").is_some_and(|c| c.eq_ignore_ascii_case("close")) {
            break;
        }
    }
    Ok(())
}
pub fn rpc(message: &Value, ask: &Ask) -> Option<Value> {
    let Some(method) = message["method"].as_str() else {
        return Some(json!({"jsonrpc": "2.0", "id": null, "error": {"code": -32600, "message": "Invalid request"}}));
    };
    let id = message.get("id")?;
    let params = &message["params"];
    let ok = |result: Value| Some(json!({"jsonrpc": "2.0", "id": id, "result": result}));
    let bad = |code: i32, m: &str| Some(json!({"jsonrpc": "2.0", "id": id, "error": {"code": code, "message": m}}));
    match method {
        "initialize" => {
            let asked = params["protocolVersion"].as_str().unwrap_or("");
            ok(json!({
                "protocolVersion": VERSIONS.iter().find(|v| **v == asked).unwrap_or(&VERSIONS[0]),
                "capabilities": {"tools": {}},
                "serverInfo": {"name": "modular-garden", "version": env!("CARGO_PKG_VERSION")},
                "instructions": tools::INSTRUCTIONS,
            }))
        }
        "ping" => ok(json!({})),
        "tools/list" => ok(json!({"tools": tools::tools()})),
        "tools/call" => {
            let name = params["name"].as_str().unwrap_or("");
            if !tools::NAMES.contains(&name) {
                return bad(-32602, "Unknown tool");
            }
            let none = json!({});
            match ask(name, params.get("arguments").unwrap_or(&none)) {
                Ok(v) => ok(json!({"content": [{"type": "text", "text": v.to_string()}]})),
                Err(e) => ok(json!({"content": [{"type": "text", "text": e}], "isError": true})),
            }
        }
        _ => bad(-32601, "Unknown method"),
    }
}
