<template lang="">
    <div>
        
    </div>
</template>
<script>
import mqtt from 'mqtt'
export default {
    data() {
        return {
            client: null
        }
    },
    mounted() {
        this.connectToClient()
    },
    methods: {
        // Define any methods you need here
        connectToClient() {
            // Koneksi ke Mosquitto via WebSocket
            this.client = mqtt.connect('ws://localhost:8083')

            this.client.on('connect', () => {
                console.log('Terhubung ke Mosquitto')
                // Subscribe ke topic
                this.client.subscribe('sensor/data')
                // Kirim data
                // this.client.publish('test/topic', 'Hello from Vue.js!')
            })

            this.client.on('message', (topic, message) => {
                console.log(`Pesan dari ${topic}: ${message.toString()}`)
            })
        },
    }
}
</script>
<style lang="">

</style>