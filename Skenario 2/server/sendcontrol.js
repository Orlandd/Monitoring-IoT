import mqtt from "mqtt";

// Konfigurasi broker dan topik kontrol
const brokerUrl = "mqtt://localhost:1883"; // Ganti sesuai IP/hostname broker kamu
const controlTopic = "esp32/control"; // Topik tempat ESP32 mendengarkan perintah kontrol

async function sendcontrol(kipas, lampu, penyiram, brokerUrl, controlTopic) {
  // const brokerUrl = "mqtt://localhost:1883"; // Ganti sesuai IP/hostname broker kamu
  // const controlTopic = "esp32/control"; // Topik tempat ESP32 mendengarkan perintah kontrol

  return new Promise((resolve, reject) => {
    const client = mqtt.connect(brokerUrl);

    client.on("connect", () => {
      const input = `kipas-${kipas} lampu-${lampu} penyiram-${penyiram}`;
      const payload = {
        kipas,
        lampu,
        penyiram,
      };
      const dataConrtrol = {
        data: input,
        time: Date.now(),
      };

      const message = JSON.stringify(payload);

      console.log(`[MQTT] Mengirim kontrol ke ${controlTopic}: ${message}`);

      client.publish(
        controlTopic,
        JSON.stringify(dataConrtrol),
        { qos: 1 },
        (err) => {
          if (err) {
            reject(`[MQTT] Gagal publish kontrol: ${err}`);
          } else {
            resolve(`[MQTT] Kontrol terkirim: ${input}`);
          }
          client.end();
        }
      );
    });

    client.on("error", (err) => {
      reject(`[MQTT] Koneksi gagal: ${err}`);
    });
  });
}

export default sendcontrol;
