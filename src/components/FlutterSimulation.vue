<template>
  <div class="canvas-wrapper">
    <div class="canvas-container" ref="containerRef">
      <canvas id="backgroundLayer" class="canvas-layer" ref="backgroundRef"></canvas>
      <canvas id="vortexLayer" class="canvas-layer" ref="vortexRef"></canvas>
      <canvas id="bladeLayer" class="canvas-layer" ref="bladeRef"></canvas>
      <canvas id="aeroLayer" class="canvas-layer" ref="aeroRef"></canvas>
      <canvas id="uiLayer" class="canvas-layer" ref="uiRef"></canvas>
    </div>
    
    <div class="legend">
      <div class="legend-item">
        <div class="legend-color" style="background: #00d4ff;"></div>
        <span>叶片截面</span>
      </div>
      <div class="legend-item">
        <div class="legend-color" style="background: #ff6b6b;"></div>
        <span>升力矢量</span>
      </div>
      <div class="legend-item">
        <div class="legend-color" style="background: #ffd93d;"></div>
        <span>阻力矢量</span>
      </div>
      <div class="legend-item">
        <div class="legend-color" style="background: #6bcb77;"></div>
        <span>尾流涡街</span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted, onUnmounted, watch, defineProps, defineEmits } from 'vue'
import { AeroelasticStability } from '../aeroelastic_framework.js'

const props = defineProps({
  windSpeed: { type: Number, default: 10 },
  angleOfAttack: { type: Number, default: 5 },
  damping: { type: Number, default: 0.05 },
  naturalFreq: { type: Number, default: 2.0 }
})

const emit = defineEmits(['update-status', 'save-snapshot'])

const containerRef = ref(null)
const backgroundRef = ref(null)
const vortexRef = ref(null)
const bladeRef = ref(null)
const aeroRef = ref(null)
const uiRef = ref(null)

let animationId = null
let aeroelasticSystem = null
let time = 0
const dt = 0.01

const vortices = ref([])
const displacementHistory = ref([])
const forceHistory = ref([])

function initCanvases() {
  const container = containerRef.value
  if (!container) return
  
  const rect = container.getBoundingClientRect()
  const dpr = window.devicePixelRatio || 1
  
  const canvases = [backgroundRef, vortexRef, bladeRef, aeroRef, uiRef]
  canvases.forEach(ref => {
    if (ref.value) {
      ref.value.width = rect.width * dpr
      ref.value.height = rect.height * dpr
      const ctx = ref.value.getContext('2d')
      ctx.scale(dpr, dpr)
    }
  })
  
  drawBackground()
}

function drawBackground() {
  const canvas = backgroundRef.value
  if (!canvas) return
  
  const ctx = canvas.getContext('2d')
  const width = canvas.width / (window.devicePixelRatio || 1)
  const height = canvas.height / (window.devicePixelRatio || 1)
  
  ctx.clearRect(0, 0, width, height)
  
  const gradient = ctx.createLinearGradient(0, 0, 0, height)
  gradient.addColorStop(0, '#0a0a1a')
  gradient.addColorStop(1, '#1a1a3a')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, width, height)
  
  ctx.strokeStyle = 'rgba(0, 212, 255, 0.1)'
  ctx.lineWidth = 1
  const gridSize = 40
  for (let x = 0; x < width; x += gridSize) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, height)
    ctx.stroke()
  }
  for (let y = 0; y < height; y += gridSize) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(width, y)
    ctx.stroke()
  }
  
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)'
  ctx.setLineDash([5, 5])
  ctx.beginPath()
  ctx.moveTo(0, height * 0.5)
  ctx.lineTo(width, height * 0.5)
  ctx.stroke()
  ctx.setLineDash([])
}

function drawBlade(ctx, width, height, displacement, angle) {
  const centerX = width * 0.3
  const centerY = height * 0.5 + displacement * height * 0.3
  
  ctx.save()
  ctx.translate(centerX, centerY)
  ctx.rotate(angle * Math.PI / 180)
  
  const chord = width * 0.25
  const thickness = chord * 0.15
  
  ctx.beginPath()
  ctx.moveTo(-chord * 0.5, 0)
  ctx.quadraticCurveTo(-chord * 0.2, -thickness, chord * 0.3, -thickness * 0.3)
  ctx.quadraticCurveTo(chord * 0.5, 0, chord * 0.3, thickness * 0.3)
  ctx.quadraticCurveTo(-chord * 0.2, thickness, -chord * 0.5, 0)
  
  const gradient = ctx.createLinearGradient(-chord * 0.5, -thickness, chord * 0.5, thickness)
  gradient.addColorStop(0, '#00d4ff')
  gradient.addColorStop(0.5, '#0099cc')
  gradient.addColorStop(1, '#006699')
  ctx.fillStyle = gradient
  ctx.fill()
  
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)'
  ctx.lineWidth = 2
  ctx.stroke()
  
  ctx.beginPath()
  ctx.arc(-chord * 0.45, 0, 3, 0, Math.PI * 2)
  ctx.fillStyle = '#fff'
  ctx.fill()
  
  ctx.restore()
}

function drawVortices(ctx, width, height) {
  const centerX = width * 0.55
  
  vortices.value.forEach(vortex => {
    const x = centerX + vortex.position.x * width * 0.1
    const y = height * 0.5 + vortex.position.y * height * 0.3
    
    const alpha = Math.max(0, 1 - vortex.age * 0.5)
    const radius = Math.abs(vortex.strength) * 20 + 5
    
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fillStyle = `rgba(107, 203, 119, ${alpha * 0.3})`
    ctx.fill()
    ctx.strokeStyle = `rgba(107, 203, 119, ${alpha})`
    ctx.lineWidth = 2
    ctx.stroke()
    
    const rotation = vortex.strength > 0 ? 1 : -1
    ctx.beginPath()
    ctx.arc(x, y, radius * 0.5, 0, Math.PI * 1.5 * rotation)
    ctx.strokeStyle = `rgba(255, 255, 255, ${alpha * 0.8})`
    ctx.lineWidth = 1.5
    ctx.stroke()
  })
}

function drawAeroForces(ctx, width, height, aeroCoeff, displacement) {
  const centerX = width * 0.3
  const centerY = height * 0.5 + displacement * height * 0.3
  
  const liftMagnitude = Math.abs(aeroCoeff.cl) * 50
  const dragMagnitude = Math.abs(aeroCoeff.cd) * 50
  
  ctx.beginPath()
  ctx.moveTo(centerX, centerY)
  ctx.lineTo(centerX, centerY - liftMagnitude)
  ctx.strokeStyle = '#ff6b6b'
  ctx.lineWidth = 3
  ctx.stroke()
  
  ctx.beginPath()
  ctx.moveTo(centerX, centerY - liftMagnitude)
  ctx.lineTo(centerX - 5, centerY - liftMagnitude + 10)
  ctx.lineTo(centerX + 5, centerY - liftMagnitude + 10)
  ctx.closePath()
  ctx.fillStyle = '#ff6b6b'
  ctx.fill()
  
  ctx.beginPath()
  ctx.moveTo(centerX, centerY)
  ctx.lineTo(centerX + dragMagnitude, centerY)
  ctx.strokeStyle = '#ffd93d'
  ctx.lineWidth = 3
  ctx.stroke()
  
  ctx.beginPath()
  ctx.moveTo(centerX + dragMagnitude, centerY)
  ctx.lineTo(centerX + dragMagnitude - 10, centerY - 5)
  ctx.lineTo(centerX + dragMagnitude - 10, centerY + 5)
  ctx.closePath()
  ctx.fillStyle = '#ffd93d'
  ctx.fill()
}

function drawForceChart(ctx, width, height) {
  const chartWidth = width * 0.3
  const chartHeight = height * 0.25
  const chartX = width - chartWidth - 20
  const chartY = 20
  
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)'
  ctx.fillRect(chartX, chartY, chartWidth, chartHeight)
  
  ctx.strokeStyle = 'rgba(0, 212, 255, 0.3)'
  ctx.lineWidth = 1
  ctx.strokeRect(chartX, chartY, chartWidth, chartHeight)
  
  if (forceHistory.value.length > 1) {
    ctx.beginPath()
    ctx.strokeStyle = '#00d4ff'
    ctx.lineWidth = 2
    
    forceHistory.value.forEach((force, i) => {
      const x = chartX + (i / (forceHistory.value.length - 1)) * chartWidth
      const y = chartY + chartHeight * 0.5 - force * chartHeight * 0.4
      
      if (i === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    })
    ctx.stroke()
  }
  
  ctx.fillStyle = '#fff'
  ctx.font = '10px Arial'
  ctx.fillText('气动力系数', chartX + 5, chartY + 15)
}

function animate() {
  const bladeCanvas = bladeRef.value
  const vortexCanvas = vortexRef.value
  const aeroCanvas = aeroRef.value
  const uiCanvas = uiRef.value
  
  if (!bladeCanvas || !vortexCanvas || !aeroCanvas || !uiCanvas) return
  
  const width = bladeCanvas.width / (window.devicePixelRatio || 1)
  const height = bladeCanvas.height / (window.devicePixelRatio || 1)
  
  const bladeCtx = bladeCanvas.getContext('2d')
  const vortexCtx = vortexCanvas.getContext('2d')
  const aeroCtx = aeroCanvas.getContext('2d')
  const uiCtx = uiCanvas.getContext('2d')
  
  bladeCtx.clearRect(0, 0, width, height)
  vortexCtx.clearRect(0, 0, width, height)
  aeroCtx.clearRect(0, 0, width, height)
  uiCtx.clearRect(0, 0, width, height)
  
  if (aeroelasticSystem) {
    const result = aeroelasticSystem.timeStepSimulation(
      props.windSpeed,
      props.angleOfAttack,
      dt
    )
    
    const displacement = result.displacements[0] * 10
    const aeroCoeff = result.aerodynamicCoefficients
    
    drawBlade(bladeCtx, width, height, displacement, props.angleOfAttack)
    
    const newVortices = aeroelasticSystem.getVortexDistribution()
    vortices.value = vortices.value
      .map(v => ({ ...v, age: v.age + dt, position: { x: v.position.x + props.windSpeed * dt * 0.1, y: v.position.y } }))
      .filter(v => v.age < 3)
      .concat(newVortices)
    
    drawVortices(vortexCtx, width, height)
    
    drawAeroForces(aeroCtx, width, height, aeroCoeff, displacement)
    
    forceHistory.value.push(aeroCoeff.cl)
    if (forceHistory.value.length > 100) forceHistory.value.shift()
    
    drawForceChart(uiCtx, width, height)
    
    emit('update-status', {
      displacement: result.displacements[0],
      velocity: result.velocities[0],
      flutterFrequency: result.criticalMode?.frequency,
      dampingRatio: result.criticalMode?.damping,
      isFlutter: result.flutterDetected,
      modalFrequencies: result.modalFrequencies
    })
    
    time += dt
  }
  
  animationId = requestAnimationFrame(animate)
}

function initSystem() {
  aeroelasticSystem = new AeroelasticStability({
    mass: 100,
    chord: 1.0,
    span: 1.0,
    naturalFreq: props.naturalFreq,
    structuralDamping: props.damping,
    numModes: 2
  })
  time = 0
  vortices.value = []
  displacementHistory.value = []
  forceHistory.value = []
}

watch([() => props.damping, () => props.naturalFreq], () => {
  initSystem()
})

onMounted(() => {
  initCanvases()
  initSystem()
  animate()
  
  window.addEventListener('resize', initCanvases)
})

onUnmounted(() => {
  if (animationId) {
    cancelAnimationFrame(animationId)
  }
  window.removeEventListener('resize', initCanvases)
})

defineExpose({
  saveSnapshot: () => {
    return {
      displacement: currentStatus.value.displacement,
      velocity: currentStatus.value.velocity,
      is_flutter: currentStatus.value.isFlutter,
      flutter_frequency: currentStatus.value.flutterFrequency,
      damping_ratio: currentStatus.value.dampingRatio,
      dominant_frequency: currentStatus.value.modalFrequencies?.[0],
      spectrum_magnitude: 0,
      modal_frequencies: currentStatus.value.modalFrequencies,
      spectrum_data: [],
      mode_shapes: [],
      aerodynamic_data: forceHistory.value
    }
  },
  reset: () => {
    initSystem()
  }
})
</script>
