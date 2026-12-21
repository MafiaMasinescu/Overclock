import type { MessageKey, Params } from '../../../i18n/translate';
import type { Action, Condition, Metric, Rule } from './rules';

type Translate = (key: MessageKey, params?: Params) => string;

function metricName(metric: Metric, t: Translate): string {
  switch (metric.kind) {
    case 'moduleTemperature': return t('automation.metric.moduleTemperature', { uid: metric.uid });
    case 'zoneTemperature': return metric.zone
      ? t('automation.metric.zoneTemperature', { ...metric.zone })
      : t('automation.metric.maxTemperature');
    case 'taskDeadlineRemaining': return t('automation.metric.taskDeadlineRemaining', { task: metric.taskId });
    default: return t(`automation.metric.${metric.kind}`);
  }
}

function threshold(metric: Metric, value: number, t: Translate): string {
  switch (metric.kind) {
    case 'moduleTemperature':
    case 'zoneTemperature': return t('automation.value.celsius', { value });
    case 'memoryPressure':
    case 'powerHeadroom':
    case 'stability': return t('automation.value.percent', { value });
    case 'taskDeadlineRemaining': return t('automation.value.seconds', { value });
    case 'usefulFlops': return t('automation.value.flops', { value });
    case 'cash': return t('automation.value.cash', { value });
    case 'queueLength': return t('automation.value.number', { value });
  }
}

function conditionText(condition: Condition, t: Translate): string {
  switch (condition.kind) {
    case 'compare': return `${metricName(condition.metric, t)} ${condition.op} ${threshold(condition.metric, condition.value, t)}`;
    case 'and':
    case 'or': return `(${condition.conditions.map((child) => conditionText(child, t)).join(` ${t(`automation.${condition.kind}`)} `)})`;
    case 'not': return t('automation.not', { condition: conditionText(condition.condition, t) });
    case 'for': return t('automation.for', { condition: conditionText(condition.condition, t), seconds: condition.seconds });
  }
}

function actionText(action: Action, t: Translate): string {
  switch (action.type) {
    case 'hw/setProfile': return t('automation.action.setProfile', { profile: t(`automation.profile.${action.profile}`) });
    case 'hw/setManual': return t('automation.action.setManual', { freq: action.freq, volt: action.volt });
    case 'hw/setThermalProtection': return t(`automation.action.${action.enabled ? 'enableProtection' : 'disableProtection'}`);
    case 'task/hold': return t('automation.action.hold', { task: action.taskId });
    case 'task/resume': return t('automation.action.resume', { task: action.taskId });
    case 'task/setWeight': return t('automation.action.setWeight', { task: action.taskId, weight: action.weight });
    case 'bench/start': return t('automation.action.startBenchmark', { benchmark: action.id });
    case 'econ/takeLoan': return t('automation.action.takeLoan', { amount: action.amount });
    case 'econ/repay': return t('automation.action.repay', { amount: action.amount });
  }
}

export function toPseudoCode(rule: Rule, t: Translate): string {
  return t('automation.ifThen', {
    condition: conditionText(rule.when, t),
    actions: rule.then.map((action) => actionText(action, t)).join('; '),
  });
}
