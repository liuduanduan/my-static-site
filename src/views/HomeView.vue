<template>
  <main class="page">
    <section class="content">
      <p class="eyebrow">A NEW BEGINNING</p>
      <h1>新网站，重新开始。</h1>
      <p class="description">基础项目已经准备好。接下来，我们再一起确定它要解决什么问题。</p>
    </section>
  </main>
</template>

<style scoped>
.page {
  min-height: 100vh;
  display: grid;
  place-items: center;
  padding: 32px 20px;
}
.content {
  width: min(100%, 680px);
  text-align: center;
}
.eyebrow {
  margin: 0 0 18px;
  color: #777;
  font-size: 12px;
  letter-spacing: 0.16em;
}
h1 {
  margin: 0;
  font-size: clamp(32px, 6vw, 52px);
  line-height: 1.2;
  font-weight: 650;
}
.description {
  margin: 22px 0 0;
  color: #666;
  font-size: 16px;
}
</style>
