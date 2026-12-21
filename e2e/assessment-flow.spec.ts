import { expect, test } from '@playwright/test';

const adminEmail = process.env.E2E_ADMIN_EMAIL ?? 'admin@e2e.local';
const adminPassword =
  process.env.E2E_ADMIN_PASSWORD ?? 'e2e-admin-password-2026';

test('completes, resumes, unlocks and preserves the full assessment report', async ({
  page,
}) => {
  await page.goto('/');
  await expect(
    page.getByRole('heading', { name: /把身体的信号/ }),
  ).toBeVisible();

  await page.getByRole('link', { name: '开始免费测评' }).click();
  await expect(page).toHaveURL(/\/assessment$/);
  await expect(
    page.getByRole('heading', { name: '先从你的方向开始' }),
  ).toBeVisible();

  await page.getByLabel(/女性/).check();
  await page.getByLabel(/减脂/).check();
  await page.getByRole('button', { name: /试过，但没坚持下来/ }).click();
  await page.getByRole('button', { name: /缓解压力/ }).click();
  await page.getByRole('button', { name: /改善体态/ }).click();
  await page.getByRole('button', { name: /保存并继续/ }).click();

  await expect(
    page.getByRole('heading', { name: '填写你的身体数据' }),
  ).toBeVisible();

  // Reloading immediately after a saved step restores the same server-side step.
  await page.reload();
  await expect(
    page.getByRole('heading', { name: '填写你的身体数据' }),
  ).toBeVisible();
  await expect(page.getByLabel('年龄')).toHaveValue('30');

  await page.getByLabel(/^年龄/).fill('32');
  await page.getByLabel(/^身高/).fill('165');
  await page.getByLabel(/^当前体重/).fill('70');
  await page.getByLabel(/^目标体重/).fill('64');
  await page.getByRole('button', { name: /保存并继续/ }).click();

  await expect(
    page.getByRole('heading', { name: '把运动拆成三个部分' }),
  ).toBeVisible();
  await page.getByRole('radio', { name: /规律运动/ }).click();
  await page.getByRole('button', { name: /保存并继续/ }).click();

  await expect(
    page.getByRole('heading', { name: '恢复状态决定计划能不能坚持' }),
  ).toBeVisible();
  await page.getByRole('radio', { name: /压力水平 4/ }).click();
  await page.getByRole('button', { name: /保存并继续/ }).click();

  await expect(
    page.getByRole('heading', { name: '不看完美食谱，只看稳定结构' }),
  ).toBeVisible();
  await page.getByLabel('每周含糖饮料次数').fill('8');
  await page.getByRole('button', { name: /保存并继续/ }).click();

  await expect(
    page.getByRole('heading', { name: '最后确认健康安全边界' }),
  ).toBeVisible();
  await page.getByRole('button', { name: /以上都没有/ }).click();
  await page.getByRole('button', { name: /保存并继续/ }).click();

  await expect(
    page.getByRole('heading', { name: '最后确认一下' }),
  ).toBeVisible();
  await expect(page.getByText('165 cm')).toBeVisible();
  await page.getByRole('button', { name: /提交并生成报告/ }).click();

  await expect(page).toHaveURL(/\/result\/[0-9a-f-]+$/);
  const resultUrl = page.url();
  await expect(
    page.getByRole('heading', { name: /你的健康基线/ }),
  ).toBeVisible();
  const accountTrigger = page.locator('.account-status__trigger');
  await expect(accountTrigger).toContainText('非会员');
  await accountTrigger.click();
  const accountPopover = page.getByRole('dialog', { name: '当前账号信息' });
  await expect(accountPopover).toContainText('用户 UUID');
  await expect(accountPopover).toContainText('PREVIEW');
  await accountTrigger.click();
  await expect(page.getByText('预测曲线已锁定')).toBeVisible();

  await page.getByRole('button', { name: /解锁完整报告/ }).click();
  const paymentDialog = page.getByRole('dialog', {
    name: '确认支付并解锁？',
  });
  await expect(paymentDialog).toBeVisible();
  await paymentDialog.getByRole('button', { name: '暂不支付' }).click();
  await expect(
    page.getByRole('heading', { name: /你的健康基线/ }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: '你的健康基线报告' }),
  ).toHaveCount(0);

  await page.getByRole('button', { name: /解锁完整报告/ }).click();
  await page
    .getByRole('dialog', { name: '确认支付并解锁？' })
    .getByRole('button', { name: /确认支付/ })
    .click();
  await expect(
    page.getByRole('heading', { name: '你的健康基线报告' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: '目标体重预测曲线' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: '你的多维健康基线' }),
  ).toBeVisible();
  await expect(
    page.getByRole('heading', { name: '优先改善清单' }),
  ).toBeVisible();
  await expect(page.getByText('当前目标不生成体重趋势曲线')).toHaveCount(0);

  await page.reload();
  await expect(
    page.getByRole('heading', { name: '你的健康基线报告' }),
  ).toBeVisible();
  await expect(page.getByText('完整报告已解锁')).toBeVisible();
  await expect(page.locator('.account-status__trigger')).toContainText('有效会员');

  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: '会员管理后台' })).toBeVisible();
  await page.getByLabel('管理员邮箱').fill(adminEmail);
  await page.getByLabel('密码').fill(adminPassword);
  await page.getByRole('button', { name: '进入管理后台' }).click();

  await expect(
    page.getByRole('heading', { name: '会员与用户管理' }),
  ).toBeVisible();
  const newestUserRow = page.locator('.admin-table tbody tr').first();
  await expect(newestUserRow).toContainText('有效会员');
  const targetUserId = await newestUserRow.locator('.user-id').getAttribute('title');
  expect(targetUserId).toBeTruthy();

  await page.getByLabel('按用户 UUID 搜索').fill(targetUserId!);
  await page.getByRole('button', { name: '查询' }).click();

  const userRow = page
    .locator('.admin-table tbody tr')
    .filter({ hasText: targetUserId!.slice(0, 8) });
  await expect(userRow).toContainText('有效会员');
  await userRow.getByRole('button', { name: '管理会员' }).click();

  const membershipDialog = page.getByRole('dialog', {
    name: '管理会员权限',
  });
  await membershipDialog.getByLabel('已取消').check();
  await membershipDialog.getByLabel('修改原因').fill('E2E cancellation check');
  await membershipDialog.getByRole('button', { name: '保存会员状态' }).click();
  await expect(page.getByRole('status')).toContainText('已取消');
  await expect(userRow).toContainText('已取消');

  await page.goto(resultUrl);
  await expect(page.getByRole('button', { name: /解锁完整报告/ })).toBeVisible();
  await expect(page.locator('.account-status__trigger')).toContainText('非会员');
  await expect(
    page.getByRole('heading', { name: '你的健康基线报告' }),
  ).toHaveCount(0);
});
