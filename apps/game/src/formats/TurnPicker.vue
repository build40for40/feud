<script setup lang="ts">
import { chip, teamOf } from './remote'
import type { RemoteProps } from './remote'

/** Lights the stage up for one team. Only for show, the app never enforces a turn. */
defineProps<RemoteProps>()
</script>

<template>
  <fieldset>
    <legend>Light up whose turn it is</legend>
    <div class="chips">
      <button
        v-for="id in view.round!.teams"
        :key="id"
        class="btn"
        :aria-pressed="view.round!.control === id"
        :style="view.round!.control === id ? chip(view, id) : {}"
        @click="act({ do: 'control', teamId: view.round!.control === id ? null : id })"
      >
        {{ teamOf(view, id)?.name }}
      </button>
    </div>
  </fieldset>
</template>
