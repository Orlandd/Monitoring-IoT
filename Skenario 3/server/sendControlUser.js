import dgram from "dgram";

async function sendControlUser(message) {
  const TARGET = "10.26.21.216";
  const PORT = 5683;
  const LOCAL_PORT = 64353;
  const socket = dgram.createSocket("udp4");

  socket.bind(() =>
    console.log(`✅ UDP socket bound on port ${socket.address().port}`)
  );

  socket.on("error", (err) => {
    console.error(err);
    socket.close();
  });

  socket.on("message", (msg, rinfo) => {
    if (msg.length < 4) {
      console.log("Received malformed message");
      return;
    }
    const tokenLen = msg[0] & 0x0f;
    let idx = 4 + tokenLen;
    while (idx < msg.length && msg[idx] !== 0xff) {
      idx += 1 + (msg[idx] & 0x0f);
    }
    if (msg[idx] === 0xff) {
      const payload = msg.slice(idx + 1).toString();
      console.log(`CoAP Response payload: ${payload}`);
    } else {
      console.log("No payload found");
    }
  });

  const input = `${message}`;

  // Build CoAP PUT request
  const payloadBuf = Buffer.from(input);
  const token = Buffer.from("token123");
  const verTypeTK = (1 << 6) | token.length;
  const msgIdBuf = Buffer.alloc(2);
  const messageId = Math.floor(Math.random() * 0xffff);
  msgIdBuf.writeUInt16BE(messageId);
  const uriPath = Buffer.from("relay");
  const optionHeader = (11 << 4) | uriPath.length;

  const coapPacket = Buffer.concat([
    Buffer.from([verTypeTK, 3]), // header + PUT code
    msgIdBuf,
    token,
    Buffer.from([optionHeader]),
    uriPath,
    Buffer.from([0xff]), // payload marker
    payloadBuf,
  ]);

  console.log(
    `[${new Date().toISOString()}] Sending CoAP PUT to ${TARGET}:${PORT} payload="${input}"`
  );

  socket.send(coapPacket, 0, coapPacket.length, PORT, TARGET, (err) => {
    if (err) {
      console.error("Send error:", err);
    } else {
      console.log("Request sent.");
    }

    // Tunggu sedikit sebelum menutup socket agar respons sempat diterima
    setTimeout(() => socket.close(), 1000);
  });
}

export default sendControlUser;
