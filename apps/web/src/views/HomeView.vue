<script setup lang="ts">
import AccountStatus from '../components/AccountStatus.vue';
import BrandMark from '../components/BrandMark.vue';
import SiteFooter from '../components/SiteFooter.vue';

const principles = [
  {
    number: '01',
    title: '每次填写，立即保存',
    body: '完成一步就同步一步。临时关闭页面，回来时仍从上次的位置继续。',
  },
  {
    number: '02',
    title: '计算留在服务端',
    body: 'BMI、每日能量估算和目标时间线由服务器统一计算，并保留算法版本。',
  },
  {
    number: '03',
    title: '你的数据由你掌握',
    body: '无需注册即可获得基础结果。完整报告解锁前，服务端不会返回预测曲线。',
  },
];
</script>

<template>
  <div class="home-page">
    <header class="home-nav">
      <div class="container home-nav__inner">
        <BrandMark />
        <nav class="home-nav__links" aria-label="主导航">
          <a href="#how-it-works">如何工作</a>
          <a href="#principles">数据原则</a>
        </nav>
        <div class="home-nav__actions">
          <AccountStatus />
          <RouterLink class="button button--small button--ink" to="/assessment">
            开始测评
          </RouterLink>
        </div>
      </div>
    </header>

    <main>
      <section class="hero">
        <div class="container hero__grid">
          <div class="hero__copy">
            <div class="eyebrow">
              <span class="eyebrow__dot"></span>
              约 5 分钟 · 无需注册 · 自动保存
            </div>
            <h1>
              把身体的信号，
              <span>变成看得懂的<wbr />下一步。</span>
            </h1>
            <p class="hero__lead">
              从目标、身体、运动、睡眠、压力、饮食和健康边界出发，获得一份清晰、克制的多维度健康基线报告。
              不制造焦虑，只给出可以理解的数字和可执行的下一步。
            </p>
            <div class="hero__actions">
              <RouterLink class="button button--primary" to="/assessment">
                开始免费测评
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <path d="M4 10h11M11 5l5 5-5 5" />
                </svg>
              </RouterLink>
              <a class="text-link" href="#how-it-works">
                看看如何计算
                <span aria-hidden="true">↓</span>
              </a>
            </div>
            <div class="hero__proof">
              <div class="avatar-stack" aria-hidden="true">
                <span>林</span><span>周</span><span>陈</span>
              </div>
              <p>
                <strong>数据只属于你</strong>
                <small>匿名会话，随关随存</small>
              </p>
            </div>
          </div>

          <div class="hero-visual" aria-label="健康数据卡片示意">
            <div class="hero-visual__orbit hero-visual__orbit--one"></div>
            <div class="hero-visual__orbit hero-visual__orbit--two"></div>
            <div class="body-figure">
              <svg viewBox="0 0 300 440" aria-hidden="true">
                <defs>
                  <linearGradient id="figure-fill" x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stop-color="#d8e8c8" />
                    <stop offset="100%" stop-color="#92b49e" />
                  </linearGradient>
                </defs>
                <circle cx="150" cy="67" r="34" fill="#f1c8ad" />
                <path
                  d="M125 102c13-11 37-11 50 0l26 49-24 51 17 106-26 94h-36l-26-94 17-106-24-51 26-49Z"
                  fill="url(#figure-fill)"
                />
                <path
                  d="M126 108 91 174M174 108l35 66"
                  fill="none"
                  stroke="#f1c8ad"
                  stroke-linecap="round"
                  stroke-width="22"
                />
                <path
                  d="M128 403h23l-6 27h-30l13-27Zm44 0h23l13 27h-30l-6-27Z"
                  fill="#264d43"
                />
                <path
                  d="M63 232h56l-13 45H50l13-45Zm118-64h55l13 45h-55l-13-45Z"
                  fill="#d7ee7d"
                />
              </svg>
            </div>

            <div class="float-card float-card--bmi">
              <span class="float-card__label">当前 BMI</span>
              <strong>22.4</strong>
              <span class="status-pill status-pill--good">健康区间</span>
            </div>

            <div class="float-card float-card--trend">
              <div class="float-card__row">
                <span>目标时间线</span>
                <span class="trend-up">稳步接近</span>
              </div>
              <svg viewBox="0 0 210 78" aria-hidden="true">
                <path
                  d="M4 20C40 24 49 47 81 43s47-25 76-19 31 17 45 12"
                  fill="none"
                  stroke="#173e35"
                  stroke-linecap="round"
                  stroke-width="3"
                />
                <path
                  d="M4 20C40 24 49 47 81 43s47-25 76-19 31 17 45 12v34H4Z"
                  fill="#99bca4"
                  opacity=".27"
                />
                <circle cx="202" cy="36" r="5" fill="#d7ee7d" stroke="#173e35" stroke-width="2" />
              </svg>
            </div>

            <div class="float-card float-card--energy">
              <span class="float-card__label">每日能量估算</span>
              <strong>1,860</strong>
              <small>kcal / 日</small>
            </div>
          </div>
        </div>
      </section>

      <section id="how-it-works" class="section how-section">
        <div class="container">
          <div class="section-heading">
            <span class="section-kicker">HOW IT WORKS</span>
            <h2>不是又一张体检表，<br />而是一条清楚的评估路径。</h2>
          </div>

          <div class="flow-grid">
            <article class="flow-card">
              <span class="flow-card__index">01</span>
              <div class="flow-card__icon">
                <svg viewBox="0 0 32 32" aria-hidden="true">
                  <path d="M7 16h18M16 7v18" />
                </svg>
              </div>
              <h3>告诉我你的方向</h3>
              <p>选择当前目标，填写基础身体数据。每一步都会立即保存到服务端。</p>
            </article>
            <article class="flow-card flow-card--accent">
              <span class="flow-card__index">02</span>
              <div class="flow-card__icon">
                <svg viewBox="0 0 32 32" aria-hidden="true">
                  <path d="M5 23 12 15l5 4 9-11" />
                  <path d="M21 8h5v5" />
                </svg>
              </div>
              <h3>服务端完成估算</h3>
              <p>
                将 Mifflin-St Jeor 公式与运动、恢复和饮食结构结合，生成四维评分、每日消耗、建议摄入范围和优先级建议。
              </p>
            </article>
            <article class="flow-card">
              <span class="flow-card__index">03</span>
              <div class="flow-card__icon">
                <svg viewBox="0 0 32 32" aria-hidden="true">
                  <path d="M8 5h16v22H8z" />
                  <path d="M12 11h8M12 16h8M12 21h5" />
                </svg>
              </div>
              <h3>带走可执行的结果</h3>
              <p>先查看 BMI 基线与风险提示，再决定是否解锁完整热量方案和预测曲线。</p>
            </article>
          </div>

          <div class="science-note">
            <div>
              <span class="section-kicker">计算透明</span>
              <h3>每个数字都有依据，也有边界。</h3>
            </div>
            <p>
              基础代谢采用成人 Mifflin-St Jeor 公式，活动系数来自每周运动天数，体重变化按约
              7,700 kcal / kg 估算。热量下限和目标 BMI 会触发安全提示，避免不合理的快速减重预测。
            </p>
          </div>
        </div>
      </section>

      <section id="principles" class="section principles-section">
        <div class="container principles-grid">
          <div class="principles-intro">
            <span class="section-kicker">BUILT WITH CARE</span>
            <h2>你只负责回答，<br />其余交给系统。</h2>
            <p>
              从会话恢复到会员权限，关键规则都在服务端执行。页面关闭、刷新或误触返回，不会打断已经完成的进度。
            </p>
            <RouterLink class="button button--light" to="/assessment">
              继续，大约五分钟
            </RouterLink>
          </div>
          <div class="principle-list">
            <article v-for="item in principles" :key="item.number">
              <span>{{ item.number }}</span>
              <div>
                <h3>{{ item.title }}</h3>
                <p>{{ item.body }}</p>
              </div>
            </article>
          </div>
        </div>
      </section>
    </main>

    <SiteFooter />
  </div>
</template>
