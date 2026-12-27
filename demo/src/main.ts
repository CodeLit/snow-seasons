import { createApp } from 'vue'
import { defineSeasonControls } from 'snow-seasons/controls'
import { defineCredit } from 'snow-seasons/credit'
import App from './App.vue'
import './style.css'

createApp(App).mount('#app')

defineCredit()
defineSeasonControls()
