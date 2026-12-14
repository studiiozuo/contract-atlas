// Unit economics and the Financial Command Center calculator. All inputs are explicit assumptions unless the
// caller passes verified supplier costs / measured sales; the UI labels which is which.
import type { FinanceAssumptions } from "../types";

export const DEFAULT_FINANCE: FinanceAssumptions = {
  retailPrice: 30,
  productionCost: 12,
  shippingCost: 5,
  feesPct: 10,
  dailyOrderTarget: 100,
  conversionRate: 0.025,
  refundRatePct: 2,
  aiMonthlyCost: 150,
  adsMonthly: 0,
  fixedMonthly: 60,
  fulfillmentDaysFloat: 7,
};

export function contribution(retail: number, production: number, shipping: number, feesPct: number) {
  return +(retail - production - shipping - (retail * feesPct) / 100).toFixed(2);
}

export interface FinanceResult {
  contributionPerOrder: number;
  marginPct: number;
  dailyRevenue: number;
  monthlyRevenue: number;
  annualRevenue: number;
  dailyContribution: number;
  monthlyContribution: number;
  requiredDailyVisitors: number;
  refundAllowanceMonthly: number;
  fulfillmentWorkingCapital: number;
  monthlyOperatingCosts: number;
  operatingProfitMonthly: number;
  breakEvenOrdersPerDay: number;
  breakEvenOrdersPerMonth: number;
}

export function calculate(a: FinanceAssumptions): FinanceResult {
  const cpo = contribution(a.retailPrice, a.productionCost, a.shippingCost, a.feesPct);
  const daily = a.dailyOrderTarget;
  const dailyRevenue = daily * a.retailPrice;
  const monthlyRevenue = dailyRevenue * 30;
  const refundAllowanceMonthly = (monthlyRevenue * a.refundRatePct) / 100;
  const monthlyContribution = cpo * daily * 30 - refundAllowanceMonthly;
  const monthlyOperatingCosts = a.aiMonthlyCost + a.adsMonthly + a.fixedMonthly;
  const effectiveCpo = cpo - (a.retailPrice * a.refundRatePct) / 100;
  const breakEvenMonth = effectiveCpo > 0 ? Math.ceil(monthlyOperatingCosts / effectiveCpo) : Infinity;
  return {
    contributionPerOrder: cpo,
    marginPct: a.retailPrice ? (cpo / a.retailPrice) * 100 : 0,
    dailyRevenue,
    monthlyRevenue,
    annualRevenue: dailyRevenue * 365,
    dailyContribution: cpo * daily,
    monthlyContribution,
    requiredDailyVisitors: a.conversionRate > 0 ? Math.ceil(daily / a.conversionRate) : Infinity,
    refundAllowanceMonthly,
    fulfillmentWorkingCapital: daily * (a.productionCost + a.shippingCost) * a.fulfillmentDaysFloat,
    monthlyOperatingCosts,
    operatingProfitMonthly: monthlyContribution - monthlyOperatingCosts,
    breakEvenOrdersPerMonth: breakEvenMonth,
    breakEvenOrdersPerDay: Number.isFinite(breakEvenMonth) ? +(breakEvenMonth / 30).toFixed(1) : Infinity,
  };
}
