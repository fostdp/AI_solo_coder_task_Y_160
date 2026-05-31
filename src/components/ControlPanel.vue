<template>
  <div class="panel">
    <h2>控制参数</h2>
    
    <div class="control-group">
      <label>
        风速
        <span class="value-display">{{ windSpeed.toFixed(1) }} m/s</span>
      </label>
      <input type="range" :value="windSpeed" @input="$emit('update:windSpeed', Number($event.target.value))" min="0" max="50" step="0.5">
    </div>

    <div class="control-group">
      <label>
        攻角
        <span class="value-display">{{ angleOfAttack.toFixed(1) }}°</span>
      </label>
      <input type="range" :value="angleOfAttack" @input="$emit('update:angleOfAttack', Number($event.target.value))" min="-15" max="30" step="0.5">
    </div>

    <div class="control-group">
      <label>
        结构阻尼
        <span class="value-display">{{ damping.toFixed(3) }}</span>
      </label>
      <input type="range" :value="damping" @input="$emit('update:damping', Number($event.target.value))" min="0.01" max="0.2" step="0.005">
    </div>

    <div class="control-group">
      <label>
        自然频率
        <span class="value-display">{{ naturalFreq.toFixed(1) }} Hz</span>
      </label>
      <input type="range" :value="naturalFreq" @input="$emit('update:naturalFreq', Number($event.target.value))" min="0.5" max="5" step="0.1">
    </div>

    <h2 style="margin-top: 20px;">实时状态</h2>

    <div class="status-display">
      <div class="status-item">
        <div class="label">位移</div>
        <div class="value">{{ status.displacement?.toFixed(4) || '0.00' }}</div>
      </div>
      <div class="status-item">
        <div class="label">速度</div>
        <div class="value">{{ status.velocity?.toFixed(4) || '0.00' }}</div>
      </div>
      <div class="status-item">
        <div class="label">颤振频率</div>
        <div class="value">{{ status.flutterFrequency?.toFixed(2) || '--' }}</div>
      </div>
      <div class="status-item">
        <div class="label">阻尼比</div>
        <div class="value">{{ status.dampingRatio?.toFixed(4) || '--' }}</div>
      </div>
    </div>

    <div :class="['flutter-status', flutterStatusClass]">
      {{ flutterStatusText }}
    </div>

    <div class="modal-info" v-if="status.modalFrequencies?.length">
      <div v-for="(freq, idx) in status.modalFrequencies" :key="idx">
        第{{ idx + 1 }}阶: {{ freq.toFixed(2) }}Hz
      </div>
    </div>

    <div class="btn-group">
      <button class="btn-primary" @click="$emit('save-snapshot')">保存快照</button>
      <button class="btn-secondary" @click="$emit('reset')">重置</button>
    </div>

    <h2 style="margin-top: 20px;">历史快照</h2>
    <div class="snapshot-list">
      <div v-if="snapshots.length === 0" style="text-align: center; color: #666; padding: 20px; font-size: 0.8rem;">
        暂无快照
      </div>
      <div v-for="snapshot in snapshots" :key="snapshot.id" class="snapshot-item" @click="$emit('load-snapshot', snapshot)">
        <span>V={{ snapshot.wind_speed }}m/s, α={{ snapshot.angle_of_attack }}°</span>
        <span :class="['flutter-indicator', snapshot.is_flutter ? 'danger' : 'stable']"></span>
      </div>
    </div>

    <div class="info-panel">
      <p><strong>说明：</strong></p>
      <p>调节风速和攻角观察颤振边界。Canvas采用5层分离渲染：背景、涡街、叶片、气动力、UI图表。</p>
    </div>
  </div>
</template>

<script setup>
import { computed, defineProps, defineEmits } from 'vue'

const props = defineProps({
  windSpeed: { type: Number, default: 10 },
  angleOfAttack: { type: Number, default: 5 },
  damping: { type: Number, default: 0.05 },
  naturalFreq: { type: Number, default: 2.0 },
  status: { type: Object, default: () => ({}) },
  snapshots: { type: Array, default: () => [] }
})

defineEmits(['update:windSpeed', 'update:angleOfAttack', 'update:damping', 'update:naturalFreq', 'save-snapshot', 'reset', 'load-snapshot'])

const flutterStatusClass = computed(() => {
  if (props.status.isFlutter) return 'danger'
  const damping = props.status.dampingRatio
  if (damping != null && damping > 0) return 'warning'
  return 'stable'
})

const flutterStatusText = computed(() => {
  if (props.status.isFlutter) return '⚠️ 颤振发生！'
  const damping = props.status.dampingRatio
  if (damping != null && damping > 0) return '⚡ 接近颤振边界'
  return '✓ 系统稳定'
})
</script>
