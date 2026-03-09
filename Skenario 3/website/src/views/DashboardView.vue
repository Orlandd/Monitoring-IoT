<!-- App.vue -->
<template>
    <div class="container mx-auto px-4 py-8">
        <h1 class="text-2xl md:text-3xl font-bold text-gray-700 mb-8 animate-fade-in">Smart Control Dashboard</h1>
        <div class="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-4 gap-6">
            <DashboardCard2 icon="thermometer" title="Suhu Udara" :value="temperature" :max="40" unit="°C"
                color="rose" />
            <DashboardCard icon="droplet" title="Kelembaban Udara" :value="humidity" :max="100" unit="%" color="sky" />
            <DashboardCard icon="sun" title="Intensitas Cahaya" :value="light" :max="100" unit="%" color="yellow" />
            <DashboardCard icon="leaf" title="Kelembaban Tanah" :value="soilMoisture" :max="100" unit="%"
                color="green" />
        </div>
        <div class="mt-8">
            <h2 class="text-xl font-semibold text-gray-700 mb-4 animate-fade-in">Kontrol Perangkat</h2>
            <div class="flex items-center space-x-4">
                <button
                    class="w-full h-16 rounded-lg shadow-md p-6  flex items-center justify-center animate-fade-in hover:bg-opacity-90 transition-colors duration-300 ease-in-out active:bg-opacity-80 "
                    :class="{
                        'bg-lime-300 hover:bg-lime-500 active:bg-lime-600': auto === 'on',
                        'bg-rose-300 hover:bg-rose-500 active:bg-rose-600': auto === 'off'
                    }" @click="changeAutoControl">
                    Auto Control
                </button>
            </div>
        </div>
        <div class="grid grid-cols-3 sm:grid-cols-3 md:grid-cols-3 gap-6 mt-10">
            <DashboardButton title="Kipas" :status="kipas" @click="sendToServer('kipas')" icon="lucide-fan" />
            <DashboardButton title="Lampu" :status="lampu" @click="sendToServer('lampu')" icon="lucide-lightbulb" />
            <DashboardButton title="Pompa Air" :status="penyiram" @click="sendToServer('penyiram')"
                icon="lucide-droplet" />
        </div>
        <div class="container mx-auto mt-10">
            <SensorChart :sensorData="sensorHistory" />
        </div>
    </div>
</template>/


<style>
@keyframes fade-in {
    from {
        opacity: 0;
        transform: translateY(-10px);
    }

    to {
        opacity: 1;
        transform: translateY(0);
    }
}

.animate-fade-in {
    animation: fade-in 0.8s ease-out forwards;
}

body {
    font-family: 'Inter', sans-serif;
}
</style>


<!-- Dengan sync server NTP -->
<script>
import { ref, reactive, onMounted, onUnmounted } from 'vue'
import mqtt from 'mqtt'
import DashboardCard from '@/components/Dashboard/DashboardCard.vue'
import DashboardButton from '@/components/Dashboard/DashboardButton.vue'
import DashboardCard2 from '@/components/Dashboard/DashboardCard2.vue'
import axios from 'axios'
import SensorChart from "@/components/Dashboard/SensorChart.vue"

export default {
    components: {
        DashboardCard,
        DashboardCard2,
        DashboardButton,
        SensorChart
    },
    setup() {
        const temperature = ref(0)
        const humidity = ref(0)
        const light = ref(0)
        const soilMoisture = ref(0)

        const kipas = ref('off')
        const lampu = ref('off')
        const penyiram = ref('off')

        const auto = ref('off')

        // ⏰ Offset waktu dari server
        const serverOffset = ref(0)

        const sensorHistory = ref([])

        // Data Chart
        const chartData = reactive({
            labels: [],
            datasets: [
                { label: "🌡️ Suhu (°C)", data: [], borderColor: "red", tension: 0.4 },
                { label: "💧 Kelembaban (%)", data: [], borderColor: "blue", tension: 0.4 },
                { label: "☀️ Cahaya (%)", data: [], borderColor: "orange", tension: 0.4 },
                { label: "🌱 Kelembaban Tanah (%)", data: [], borderColor: "green", tension: 0.4 },
            ],
        })

        let intervalAll = null

        // Fungsi sync waktu ke server Node.js
        const syncTimeWithServer = async () => {
            try {
                const res = await fetch('https://server.alvenorlando.site/time') // ganti sesuai alamat server Node.js
                const data = await res.json()
                const serverTime = data.serverTime
                const localTime = Date.now()
                serverOffset.value = serverTime - localTime
                console.log('[TIME SYNC] Offset:', serverOffset.value, 'ms')
            } catch (err) {
                console.error('Gagal sync waktu:', err)
            }
        }

        // Fungsi dapatkan waktu sinkron
        const getSyncedTime = () => {
            return Date.now() + serverOffset.value
        }

        // 🔹 Ambil semua data dari API

        // 🔹 Ambil semua data sensor dari API MySQL
        const fetchFromMySQLAll = async () => {
            try {
                const res = await axios.get("https://end.alvenorlando.site/api/sensor/all")
                const rows = res.data
                if (!rows || !rows.length) return
                console.log("✅ Data MySQL:", rows)
                sensorHistory.value = rows
            } catch (err) {
                console.error("❌ Gagal ambil semua data MySQL:", err)
            }

            try {
                const res = await axios.get("https://end.alvenorlando.site/api/kontrol/latest");
                // kontrol.value = res.data;
                auto.value = res.data.otomatis === 1 ? 'on' : 'off';
                kipas.value = res.data.kipas === 1 ? 'on' : 'off';
                lampu.value = res.data.lampu === 1 ? 'on' : 'off';
                penyiram.value = res.data.penyiram === 1 ? 'on' : 'off';
                console.log("✅ Data kontrol:", res.data);
            } catch (err) {
                console.error("❌ Gagal ambil data kontrol:", err.response?.data || err.message);
            }
        }

        const connectToMQTT = () => {
            const client = mqtt.connect('wss://broker.hivemq.com:8884/mqtt')

            client.on('connect', () => {
                console.log('✅ Terhubung ke broker')
                client.subscribe('popopo/sensor/data')
            })

            client.on('message', async (topic, message) => {
                try {
                    const data = JSON.parse(message.toString())
                    if (data.suhu !== undefined) temperature.value = data.suhu
                    if (data.kelembapan !== undefined) humidity.value = data.kelembapan
                    if (data.lampu !== undefined) {
                        light.value = ((4095 - data.lampu) / 4095) * 100
                    }
                    if (data.tanah !== undefined) {
                        soilMoisture.value = ((4095 - data.tanah) / 4095) * 100
                    }
                    if (data.time !== undefined) {
                        console.log('time:', data.time)
                        console.log(
                            '[DELAY SENSOR] ',
                            getSyncedTime() - data.time,
                            'ms'
                        )
                    }

                    try {
                        // Simpan data sensor ke MySQL
                        const payload = {
                            temperature: temperature.value,
                            humidity: humidity.value,
                            light: light.value,
                            soil: soilMoisture.value,
                            delay: data.time ? getSyncedTime() - data.time : null,
                            weather: data.weather,
                            time: getSyncedTime(),

                        }

                        const res = await axios.post("https://end.alvenorlando.site/api/user/add", payload);
                        this.message = res.data.message;
                        console.log("✅ Inserted ID:", res.data.insertedId);
                    } catch (err) {
                        console.error("❌ Error tambah kontrol:", err);
                        this.message = "Gagal tambah data kontrol";
                    }
                } catch (err) {
                    console.error('Gagal parsing JSON dari MQTT:', err)
                }
            })
        }

        const getSensor = async () => {
            try {
                const res = await axios.get("https://server.alvenorlando.site/api/sensor/latest")
                const data = res.data

                console.log(data)

                if (data.suhu !== undefined) temperature.value = data.suhu
                if (data.kelembapan !== undefined) humidity.value = data.kelembapan
                if (data.lampu !== undefined) {
                    light.value = ((4095 - data.lampu) / 4095) * 100
                }
                if (data.tanah !== undefined) {
                    soilMoisture.value = ((4095 - data.tanah) / 4095) * 100
                }
                if (data.time !== undefined) {
                    console.log('time:', data.time)
                    console.log(
                        '[DELAY SENSOR] ',
                        getSyncedTime() - data.time - data.age,
                        'ms'
                    )
                }

                try {
                    // Simpan data sensor ke MySQL
                    // const payload = {
                    //     temperature: temperature.value,
                    //     humidity: humidity.value,
                    //     light: light.value,
                    //     soil: soilMoisture.value,
                    //     delay: data.time ? getSyncedTime() - data.time - data.age : null,
                    //     weather: data.weather,
                    //     time: getSyncedTime(),

                    // }

                    let delay = data.time ? getSyncedTime() - data.time - data.age : null;

                    const payload = {
                        temperature: temperature.value,
                        humidity: humidity.value,
                        light: light.value,
                        soil: soilMoisture.value,
                        delay: delay,
                        weather: data.weather,
                        time: getSyncedTime(),
                        awal: data.time,
                        akhir: delay + data.time + data.age
                    }

                    const res = await axios.post("https://end.alvenorlando.site/api/user/add", payload);
                    console.log("✅ Inserted ID:", res.data.insertedId);
                } catch (err) {
                    console.error("❌ Error tambah kontrol:", err);
                    this.message = "Gagal tambah data kontrol";
                }

            } catch (error) {
                console.error("error get data sensor:", error)
            }
        }

        const toggleStatus = (val) => (val === 'on' ? 'off' : 'on')
        // const toggleStatusSQL = (val) => (val == 1 ? 0 : 1)


        const sendToServer = async (control) => {

            // ======================= Kirim ke MySQL =======================

            let updatedStatus = {}

            if (control === 'kipas') {
                kipas.value = toggleStatus(kipas.value)
                updatedStatus.kipas = kipas.value
            } else if (control === 'lampu') {
                lampu.value = toggleStatus(lampu.value)
                updatedStatus.lampu = lampu.value
            } else if (control === 'penyiram') {
                penyiram.value = toggleStatus(penyiram.value)
                updatedStatus.penyiram = penyiram.value
            }

            // 🚀 Payload dengan waktu sinkron (bukan Date.now langsung)
            const payload = {
                dataControl: `${control}-${updatedStatus[control]}`,
                time: getSyncedTime()
            }

            try {
                const res = await axios.put(`https://end.alvenorlando.site/api/kontrol/update/1`, {
                    control: control,
                    status: updatedStatus[control] === 'on' ? 1 : 0
                });
                console.log("✅ Update berhasil:", res.data);
            } catch (err) {
                console.error("❌ Gagal update:", err);
            }

            try {
                const res = await axios.post("https://server.alvenorlando.site/api/user/control", payload);
                console.log("✅ Inserted ID:", res);
            } catch (error) {

            }

            // const client = mqtt.connect('wss://broker.hivemq.com:8884/mqtt')
            // client.on('connect', () => {
            //     client.publish('popopo/control/data', JSON.stringify(payload))
            // })
        }

        const changeAutoControl = async () => {
            auto.value = toggleStatus(auto.value)

            if (auto.value === 'on') {
                kipas.value = 'off'
                lampu.value = 'off'
                penyiram.value = 'off'

                try {
                    const res = await axios.put("https://end.alvenorlando.site/api/kontrol/otomatis/1?otomatis=1")
                    console.log("✅ Update berhasil:", res.data);
                } catch (err) {
                    console.error("❌ Gagal update:", err);
                }

            } else {
                try {
                    const res = await axios.put("https://end.alvenorlando.site/api/kontrol/otomatis/1?otomatis=0");

                    console.log("✅ Update berhasil:", res.data);
                } catch (err) {
                    console.error("❌ Gagal update:", err);
                }
            }

            const autoRef = doc(db, 'devices', 'autoControl')
            await updateDoc(autoRef, { auto: auto.value })
        }

        onMounted(() => {
            syncTimeWithServer()         // ⏰ sync pertama kali
            setInterval(syncTimeWithServer, 10 * 60 * 1000) // sync ulang tiap 10 menit
            // connectToMQTT()
            getSensor()
            setInterval(getSensor, 15000)
            fetchFromMySQLAll()
            intervalAll = setInterval(fetchFromMySQLAll, 5000)       // 5 detik sekali
        })

        onUnmounted(() => {
            clearInterval(intervalAll)
        })

        return {
            temperature,
            humidity,
            light,
            soilMoisture,
            kipas,
            lampu,
            penyiram,
            auto,
            sendToServer,
            changeAutoControl,
            chartData,
            sensorHistory
        }
    }
}
</script>