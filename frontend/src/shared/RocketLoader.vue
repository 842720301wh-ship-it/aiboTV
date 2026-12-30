<template>
  <svg class="rocket-loader" viewBox="0 0 96 96" role="status" aria-label="加载中">
    <g stroke="#94ffe0" stroke-linecap="round" stroke-width="2">
      <path v-for="(x, i) in [13, 23, 73, 83]" :key="x" class="streak"
        :d="`M${x} 0v${i % 2 ? 9 : 4}`" :style="{ animationDelay: -i * 0.37 + 's' }" />
    </g>
    <g class="ship">
      <g class="flame">
        <path fill="#42e6b1" d="M41 58Q39 68 48 83Q57 68 55 58Z" />
        <path fill="#edfff8" d="M45 58Q44 65 48 72Q52 65 51 58Z" />
      </g>
      <path fill="#28c798" d="M39 39Q28 46 30 61L42 54H54L66 61Q68 46 57 39Z" />
      <path fill="#eafffa" d="M48 11Q30 28 40 56H56Q66 28 48 11Z" />
      <path fill="#42e6b1" d="M48 11Q42 17 40 24Q48 27 56 24Q54 17 48 11Z" />
      <circle cx="48" cy="36" r="6" fill="#103445" stroke="#42e6b1" stroke-width="2" />
      <circle cx="46" cy="34" r="1.5" fill="white" />
      <rect x="39" y="55" width="18" height="4" rx="2" fill="#79efcd" />
    </g>
  </svg>
</template>

<style scoped>
.rocket-loader {
  display: block;
  width: 88px;
  height: 88px;
  overflow: hidden;
  pointer-events: none;
}
.rocket-loader.overlay {
  padding: 0;
  border-radius: 50%;
}
.flame {
  transform-origin: 48px 58px;
  filter: drop-shadow(0 2px 4px #42e6b1);
}
.streak {
  opacity: 0;
}
@media (prefers-reduced-motion: no-preference) {
  .ship { animation: launch 2s ease-in-out infinite; }
  .flame { animation: thrust 140ms ease-in-out infinite alternate; }
  .streak { animation: flyby 640ms linear infinite; }
}
@keyframes launch {
  0% { transform: translateY(86px); }
  28% { transform: translateY(-4px); }
  62% { transform: translateY(5px); }
  100% { transform: translateY(-96px); }
}
@keyframes thrust {
  from { transform: scaleY(.65); }
  to { transform: scaleY(1.2); }
}
@keyframes flyby {
  0% { transform: translateY(-10px); }
  25%, 70% { opacity: .8; }
  100% { transform: translateY(96px); }
}
</style>
