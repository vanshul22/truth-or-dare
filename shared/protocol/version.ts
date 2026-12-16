/**
 * Wire-protocol version shared by the web app and the Worker.
 * Bump it on any breaking change to commands or snapshots. The server
 * rejects older clients with PROTOCOL_OUTDATED (close code 4009).
 */
export const PROTOCOL_VERSION = 1;
