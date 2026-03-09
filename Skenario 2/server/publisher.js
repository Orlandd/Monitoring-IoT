import mqtt from "mqtt";

// Fungsi untuk mengirim data
function publishData(client, topic, data) {
  const payload = JSON.stringify(data);
  client.publish(topic, payload, { qos: 1 }, (err) => {
    if (!err) {
      console.log(`Data dikirim ke ${topic}:`, data);
    } else {
      console.error("Gagal publish:", err);
    }
  });
}

// Fungsi utama untuk memulai publisher
export function startPublisher(
  brokerUrl = "mqtt://broker.hivemq.com",
  topic = "lain/topic",
  data
) {
  if (!data) {
    console.error("Error: Parameter data tidak boleh kosong");
    return null;
  }

  const client = mqtt.connect(brokerUrl);

  // Ketika terkoneksi ke broker
  // client.on("connect", () => {
  //   console.log("Publisher terhubung ke broker MQTT");

  //   // Kirim data setiap 5 detik
  //   setInterval(() => {
  //     publishData(client, topic, data);
  //   }, 5000);
  // });

  client.on("connect", () => {
    console.log("Publisher terhubung ke broker MQTT");
    publishData(client, topic, data);
  });

  // Tangani error
  client.on("error", (err) => {
    console.error("Error publisher:", err);
  });

  // Tangani penutupan koneksi
  client.on("close", () => {
    console.log("Koneksi publisher terputus");
  });

  return client; // Kembalikan client untuk kontrol lebih lanjut jika perlu
}

// Ekspor fungsi
// module.exports = { startPublisher };
