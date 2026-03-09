<template>
    <div class="bg-white p-4 rounded-lg shadow-md w-full ">
        <Line :data="chartData" :options="chartOptions" />
    </div>
</template>

<script>
import {
    Chart as ChartJS,
    Title,
    Tooltip,
    Legend,
    LineElement,
    PointElement,
    LinearScale,
    CategoryScale,
} from "chart.js";
import { Line } from "vue-chartjs";

ChartJS.register(
    Title,
    Tooltip,
    Legend,
    LineElement,
    PointElement,
    LinearScale,
    CategoryScale
);

export default {
    name: "LineChart",

    components: { Line },
    props: {
        sensorData: {
            type: Array,
            required: true,
        },
    },
    computed: {
        chartData() {
            const latestData = this.sensorData.slice(-30);
            return {
                labels: latestData.map((d) =>
                    new Date(d.time).toLocaleTimeString()
                ),
                datasets: [
                    {
                        label: "Temperature (°C)",
                        data: latestData.map((d) => d.temperature),
                        borderColor: "red",
                        backgroundColor: "rgba(255,0,0,0.2)",
                        tension: 0.3,
                    },
                    {
                        label: "Humidity (%)",
                        data: latestData.map((d) => d.humidity),
                        borderColor: "blue",
                        backgroundColor: "rgba(0,0,255,0.2)",
                        tension: 0.3,
                    },
                    {
                        label: "Light (%)",
                        data: latestData.map((d) => ((4095 - d.light) / 4095) * 100),
                        borderColor: "orange",
                        backgroundColor: "rgba(255,165,0,0.2)",
                        tension: 0.3,
                    },
                    {
                        label: "Soil (%)",
                        data: latestData.map((d) => ((4095 - d.soil) / 4095) * 100),
                        borderColor: "green",
                        backgroundColor: "rgba(0,255,0,0.2)",
                        tension: 0.3,
                    },

                ],
            };
        },
        chartOptions() {
            return {
                responsive: true,
                plugins: {
                    legend: {
                        position: "top",
                    },
                    title: {
                        display: true,
                        text: "Sensor Data Line Chart",
                    },
                },
                scales: {
                    x: {
                        title: {
                            display: true,
                            text: "Time",
                        },
                    },
                    y: {
                        title: {
                            display: true,
                            text: "Value",
                        },
                    },
                },
            };
        },
    },
};
</script>
