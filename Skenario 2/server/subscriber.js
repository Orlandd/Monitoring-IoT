// subscriber.js
import mqtt from "mqtt";

export function startSubscriber(brokerUrl, topic, callback) {
  const client = mqtt.connect(brokerUrl);

  client.on("connect", () => {
    console.log("Terhubung ke broker MQTT");
    client.subscribe(topic, (err) => {
      if (err) {
        console.error("Gagal subscribe:", err);
      } else {
        console.log(`Subscribe ke topik ${topic}`);
      }
    });
  });

  client.on("message", (receivedTopic, message) => {
    if (receivedTopic === topic) {
      try {
        const parsed = message;
        callback(parsed); // Panggil callback dengan data
      } catch (err) {
        console.error("Gagal parsing message:", err);
      }
    }
  });
}
