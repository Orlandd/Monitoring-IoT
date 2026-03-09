function sistemKontrol(temperature, humidity, light, soilMoisture) {
  // === Fungsi keanggotaan segitiga ===
  function triangle(x, a, b, c) {
    if (x <= a) return 0;
    else if (x >= c) return 0;
    else if (x >= a && x <= b) return (x - a) / (b - a);
    else if (x >= b && x <= c) return (c - x) / (c - b);
  }

  // === Input sensor ===
  const suhu = temperature; // °C
  const kelembabanUdara = humidity; // %
  const cahaya = light; // nilai 0–4095
  const kelembabanTanah = soilMoisture; // nilai 0–4095

  // === Fuzzifikasi ===
  const fz = {
    suhu: {
      rendah: triangle(suhu, 0, 0, 20),
      sedang: triangle(suhu, 15, 22.5, 30),
      tinggi: triangle(suhu, 25, 35, 45),
    },
    kelembabanUdara: {
      rendah: triangle(kelembabanUdara, 0, 30, 50),
      sedang: triangle(kelembabanUdara, 40, 60, 80),
      tinggi: triangle(kelembabanUdara, 70, 100, 100),
    },
    cahaya: {
      rendah: triangle(cahaya, 0, 0, 1365), // terang
      sedang: triangle(cahaya, 1200, 2000, 2800), // redup
      tinggi: triangle(cahaya, 2600, 4095, 4095), // gelap
    },
    kelembabanTanah: {
      rendah: triangle(kelembabanTanah, 0, 0, 1365), // basah
      sedang: triangle(kelembabanTanah, 1200, 2000, 2800), // lembab
      tinggi: triangle(kelembabanTanah, 2600, 4095, 4100), // kering
    },
  };

  // === Daftar kategori ===
  const tanahLevels = ["rendah", "sedang", "tinggi"]; // basah, lembab, kering
  const suhuLevels = ["rendah", "sedang", "tinggi"]; // dingin, sedang, panas
  const udaraLevels = ["rendah", "sedang", "tinggi"];
  const cahayaLevels = ["rendah", "sedang", "tinggi"]; // terang, redup, gelap

  // === Buat semua kombinasi rule otomatis (81 rule) ===
  const rules = [];
  tanahLevels.forEach((tanah) => {
    suhuLevels.forEach((suhuLvl) => {
      udaraLevels.forEach((udara) => {
        cahayaLevels.forEach((cah) => {
          let penyiram = "OFF";
          let kipas = "OFF";
          let lampu = "OFF";

          // === Logika penyiram ===
          // Penyiram ON jika tanah sedang atau tinggi (lembab/kering)
          if (tanah !== "rendah") penyiram = "ON";

          // === Logika kipas ===
          // Kipas ON jika suhu tinggi (panas)
          if (suhuLvl === "tinggi") kipas = "ON";

          // === Logika lampu ===
          // Lampu ON jika cahaya tinggi (gelap)
          if (cah === "tinggi") lampu = "ON";

          // === Simpan rule ===
          rules.push({
            tanah: fz.kelembabanTanah[tanah],
            suhu: fz.suhu[suhuLvl],
            udara: fz.kelembabanUdara[udara],
            cahaya: fz.cahaya[cah],
            penyiram,
            kipas,
            lampu,
          });
        });
      });
    });
  });

  // === Evaluasi fuzzy rules ===
  const hasil = { penyiram: 0, kipas: 0, lampu: 0 };

  rules.forEach((rule) => {
    const alphaPenyiram = rule.tanah; // hanya tanah & udara
    const alphaKipas = rule.suhu; // hanya suhu & udara
    const alphaLampu = Math.max(rule.cahaya, fz.kelembabanUdara.rendah);

    if (rule.penyiram === "ON")
      hasil.penyiram = Math.max(hasil.penyiram, alphaPenyiram);

    if (rule.kipas === "ON") hasil.kipas = Math.max(hasil.kipas, alphaKipas);

    if (rule.lampu === "ON") hasil.lampu = Math.max(hasil.lampu, alphaLampu);
  });

  // === Keputusan akhir ===
  const penyiram = hasil.penyiram > 0.5 ? "ON" : "OFF";
  const kipas = hasil.kipas > 0.5 ? "ON" : "OFF";
  const lampu = hasil.lampu > 0.5 ? "ON" : "OFF";

  // === Output hasil kontrol ===
  console.log("\n=== HASIL KONTROL FUZZY ===");
  console.log(`Suhu             : ${suhu} °C`);
  console.log(`Kelembaban Udara : ${kelembabanUdara} %`);
  console.log(`Cahaya (LDR)     : ${cahaya}`);
  console.log(`Kelembaban Tanah : ${kelembabanTanah}`);
  console.log("-----------------------------");
  console.log(`Penyiram  : ${penyiram}`);
  console.log(`Kipas     : ${kipas}`);
  console.log(`Lampu     : ${lampu}`);
  console.log(`Confidence : ${JSON.stringify(hasil)}`);

  return { penyiram, kipas, lampu, confidence: hasil };
}

// === Contoh uji coba ===
// sistemKontrol(29, 72, 4000, 3632); // Suhu tinggi, udara rendah, cahaya gelap, tanah kering
// sistemKontrol(29, 100, 3873, 4005); // Suhu tinggi, udara rendah, cahaya gelap, tanah kering
// sistemKontrol(31.3, 78.4, 434, 1130); // Suhu tinggi, udara rendah, cahaya gelap, tanah kering
// sistemKontrol(28.3, 78.8, 384, 3464); // Suhu tinggi, udara rendah, cahaya gelap, tanah kering
// sistemKontrol(28.3, 74.9, 2193, 3469); // Suhu tinggi, udara rendah, cahaya gelap, tanah kering
// sistemKontrol(28.3, 75.2, 3517, 3549); // Suhu tinggi, udara rendah, cahaya gelap, tanah kering
// sistemKontrol(28.2, 77.2, 3291, 4000); // Suhu tinggi, udara rendah, cahaya gelap, tanah kering

// sistemKontrol(31.3, 78.4, 434, 1130); // Suhu tinggi, udara rendah, cahaya gelap, tanah kering
// sistemKontrol(28.2, 77.2, 3391, 4090); // Suhu tinggi, udara rendah, cahaya gelap, tanah kering

export default sistemKontrol;
