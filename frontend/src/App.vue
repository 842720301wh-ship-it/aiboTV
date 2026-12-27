<script setup>
import UpdatePrompt from './features/settings/UpdatePrompt.vue';
import CatalogView from './features/catalog/CatalogView.vue';
import SettingsDrawer from './features/settings/SettingsDrawer.vue';
import PlayerView from './features/player/PlayerView.vue';
import { useNavigation } from './app/useNavigation';
import { useSync } from './stores/sync';
useSync();
const { active, drawer, panel, open, close, settings, show } = useNavigation();
</script>
<template>
  <CatalogView @play="open" @settings="settings" />
  <SettingsDrawer :drawer="drawer" :panel="panel" @show="show" @close="close" />
  <PlayerView v-if="active" :item="active" @close="close" />
  <UpdatePrompt :blocked="!!active || drawer" :viewing="panel === '软件更新'" />
</template>
