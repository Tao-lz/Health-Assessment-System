import { createRouter, createWebHistory } from 'vue-router';
import HomeView from './views/HomeView.vue';
import AssessmentView from './views/AssessmentView.vue';
import AdminView from './views/AdminView.vue';
import ResultView from './views/ResultView.vue';

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    {
      path: '/',
      name: 'home',
      component: HomeView,
    },
    {
      path: '/assessment',
      name: 'assessment',
      component: AssessmentView,
    },
    {
      path: '/result/:id',
      name: 'result',
      component: ResultView,
    },
    {
      path: '/admin',
      name: 'admin',
      component: AdminView,
    },
    {
      path: '/:pathMatch(.*)*',
      redirect: '/',
    },
  ],
  scrollBehavior: () => ({ top: 0 }),
});
