<template>
  <button
    class="w-full h-16 rounded-lg shadow-md p-6 flex items-center justify-center animate-fade-in hover:bg-opacity-90 transition-colors duration-300 ease-in-out active:bg-opacity-80"
    :class="{
      'bg-lime-300 hover:bg-lime-500 active:bg-lime-600': status === 'on',
      'bg-rose-300 hover:bg-rose-500 active:bg-rose-600': status === 'off'
    }">
    <div class="flex items-center space-x-3">
      <component :is="icons[icon]" class="w-6 h-6" />
      <span class="text-lg font-semibold ">{{ title }}</span>
    </div>
  </button>
</template>

<script>
import { Fan, Lamp, Droplet, Lightbulb } from 'lucide-vue-next'

export default {
  name: 'DashboardButton',
  props: {
    title: {
      type: String,
      default: 'Button'
    },
    icon: {
      type: String,
      default: 'lucide-fan'
    },
    status: {
      type: String,
      default: ''
    }
  },
  components: {
    Fan,
    Lamp,
    Droplet,
    Lightbulb
  },
  data() {
    return {
      icons: {
        'lucide-fan': Fan,
        'lucide-lamp': Lamp,
        'lucide-droplet': Droplet,
        'lucide-lightbulb': Lightbulb
      }
    }
  },
  methods: {
    handleClick() {
      this.$emit('click') // penting jika parent ingin tahu klik
    }
  }
}
</script>
