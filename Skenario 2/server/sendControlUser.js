/**
 * Mengirim pesan kontrol melalui koneksi MQTT yang sudah ada.
 * @param {string} message - Pesan yang akan dikirim.
 * @param {import("mqtt").MqttClient} mqttClient - Instance MQTT yang sudah connect.
 * @param {string} topic - Topik MQTT tujuan.
 * @returns {Promise<void>}
 */
function sendControlUser(message, mqttClient, topic) {
  return new Promise((resolve, reject) => {
    if (!mqttClient.connected) {
      return reject(new Error("MQTT client not connected"));
    }

    console.log(`📤 Publishing to topic "${topic}" with message="${message}"`);

    mqttClient.publish(topic, message, { qos: 0 }, (err) => {
      if (err) {
        console.error("❌ Publish error:", err);
        reject(err);
      } else {
        console.log("✅ Message published.");
        resolve();
      }
    });
  });
}

export default sendControlUser;
