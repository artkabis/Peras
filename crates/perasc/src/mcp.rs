//! `perasc serve --mcp` (decision 0057, option m1): the MCP envelope of
//! `perasc-mcp` over the queries of `perasc serve`, in this process, with
//! the same files and analyses kept.

use std::io::{self, Write};

use perasc_mcp::Backend;
use serde_json::Value;

use crate::query::Server;

impl Backend for Server {
    fn handle(&mut self, request: &Value) -> Option<Value> {
        Self::handle(self, request)
    }
    fn held(&self, file: &str) -> Option<String> {
        Self::held(self, file).map(str::to_owned)
    }
}

/// Serves MCP on the standard streams, from the folder it is started in.
///
/// # Errors
///
/// When standard input or output fails.
pub fn serve(out: &mut dyn Write) -> io::Result<u8> {
    let root = std::fs::canonicalize(".")?;
    let mut server = Server::default();
    perasc_mcp::serve(
        &mut server,
        perasc_driver::VERSION,
        &root,
        &mut io::stdin().lock(),
        out,
    )
}
