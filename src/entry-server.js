import { createSSRApp } from 'vue'
import App from './App.vue'
import './style.css'

export async function render(url) {
  const app = createSSRApp(App)
  
  const initialState = {
    appName: '叶片颤振模拟平台',
    version: '2.0.0',
    features: [
      '气弹稳定性分析',
      '动态失速模拟',
      '复特征值求解',
      '频谱可视化'
    ]
  }

  const appHtml = await new Promise((resolve) => {
    import('vue/server-renderer').then(({ renderToString }) => {
      renderToString(app).then((html) => {
        resolve(html)
      })
    })
  })

  const headTags = `
    <meta name="description" content="风力发电机叶片颤振模拟 - 专业气弹稳定性分析平台">
    <meta property="og:title" content="叶片颤振模拟平台">
    <meta property="og:description" content="专业的气弹稳定性分析工具，支持动态失速模拟、复特征值求解、频谱可视化">
  `

  return {
    appHtml,
    headTags,
    initialState
  }
}
