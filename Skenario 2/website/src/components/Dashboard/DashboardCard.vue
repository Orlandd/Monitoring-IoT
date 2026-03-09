<!-- components/DashboardCard.vue -->
<template>
    <div
        class="bg-white rounded-2xl shadow-lg p-6 flex flex-col items-center transition-all hover:scale-[1.02] animate-slide-up">
        <div class="relative w-45 h-45 mb-4 ">
            <!-- SVG Circle Progress -->
            <svg class="w-full h-full" viewBox="0 0 100 100">
                <!-- Background track -->
                <circle cx="50" cy="50" :r="radius" fill="none" :stroke="colors[color].bg" stroke-width="8"
                    stroke-opacity="0.2" />
                <!-- Progress circle -->
                <circle cx="50" cy="50" :r="radius" fill="none" :stroke="colors[color].progress" stroke-width="8"
                    stroke-linecap="round" :stroke-dasharray="circumference" :stroke-dashoffset="dashOffset"
                    transform="rotate(-90 50 50)" class="transition-all duration-1000 ease-out" />
            </svg>

            <!-- Center content -->
            <div class="absolute inset-0 flex flex-col items-center justify-center">
                <div class="w-12 h-12 flex items-center justify-center rounded-full mb-2"
                    :class="`bg-gradient-to-br ${colors[color].from} ${colors[color].to}`">
                    <component :is="iconComponent" class="w-5 h-5 text-white" />
                </div>
                <div class="text-xl font-bold text-gray-800">
                    {{ Math.round((value / max) * 100) }}<span class="text-sm">{{ unit }}</span>
                </div>
            </div>
        </div>

        <h2 class="text-lg text-center font-semibold text-gray-600">{{ title }}</h2>
        <div class="mt-1 text-sm text-gray-500">
            {{ Math.round((value / max) * 100) }}% of max
        </div>
    </div>
</template>

<script setup>
import { Thermometer, Droplet, Sun, Leaf } from 'lucide-vue-next'
import { computed } from 'vue'

const props = defineProps({
    title: String,
    value: Number,
    max: Number,
    unit: String,
    color: {
        type: String,
        default: 'sky',
        validator: (value) => ['rose', 'sky', 'yellow', 'green'].includes(value)
    },
    icon: String
})

const radius = 44
const circumference = computed(() => 2 * Math.PI * radius)
const progress = computed(() => props.value / props.max)
const dashOffset = computed(() => circumference.value * (1 - progress.value))

const colors = {
    rose: {
        bg: '#fecdd3',
        progress: '#f43f5e',
        from: 'from-rose-200',
        to: 'to-rose-400'
    },
    sky: {
        bg: '#bae6fd',
        progress: '#0ea5e9',
        from: 'from-sky-200',
        to: 'to-sky-400'
    },
    yellow: {
        bg: '#fef08a',
        progress: '#eab308',
        from: 'from-yellow-200',
        to: 'to-yellow-400'
    },
    green: {
        bg: '#bbf7d0',
        progress: '#22c55e',
        from: 'from-green-200',
        to: 'to-green-400'
    }
}

const icons = {
    thermometer: Thermometer,
    droplet: Droplet,
    sun: Sun,
    leaf: Leaf
}

const iconComponent = icons[props.icon] || Thermometer
</script>

<style scoped>
@keyframes slide-up {
    from {
        opacity: 0;
        transform: translateY(10px);
    }

    to {
        opacity: 1;
        transform: translateY(0);
    }
}

.animate-slide-up {
    animation: slide-up 0.8s ease-out;
}
</style>