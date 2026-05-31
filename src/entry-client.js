import { createApp } from 'vue'
import App from './App.vue'
import './style.css'

const app = createApp(App)

if (window.__INITIAL_STATE__) {
  app.config.globalProperties.$initialState = window.__INITIAL_STATE__
}

app.mount('#app')
