import {
  Injectable,
  BadRequestException,
} from '@nestjs/common';

import {
  MeetingAccountabilitySettings,
} from './meeting-accountability-settings.entity';

export interface MeetingPerformanceMetrics {
  assignedMeetings: number;
  completedMeetings: number;

  createdOrders: number;
  approvedOrders: number;
  paymentQualifiedOrders: number;

  installationCompletedOrders: number;
  generationStartedOrders: number;
  projectCompletedOrders: number;
  fullPaymentCompletedOrders: number;
  projectAndPaymentCompletedOrders: number;

  meetingTarget?: number;
  orderTarget?: number;
}

@Injectable()
export class MeetingPerformanceService {

  private round(value: number): number {
    return Math.round(
      (value + Number.EPSILON) * 100,
    ) / 100;
  }

  private normalizeCount(
    value: number,
    field: string,
  ): number {
    const normalized = Number(value);

    if (
      !Number.isSafeInteger(normalized) ||
      normalized < 0
    ) {
      throw new BadRequestException(
        `Invalid performance metric: ${field}`,
      );
    }

    return normalized;
  }

  private calculatePercentage(
    numerator: number,
    denominator: number,
  ) {
    if (denominator <= 0) {
      return {
        rawPercentage: null,
        percentage: 0,
        hasValidDenominator: false,
      };
    }

    const rawPercentage =
      (numerator / denominator) * 100;

    return {
      rawPercentage:
        this.round(rawPercentage),

      percentage:
        Math.min(
          100,
          Math.max(0, rawPercentage),
        ),

      hasValidDenominator: true,
    };
  }

  calculatePerformance(
    metrics: MeetingPerformanceMetrics,
    settings: MeetingAccountabilitySettings,
  ) {
    const assignedMeetings =
      this.normalizeCount(
        metrics.assignedMeetings,
        'assignedMeetings',
      );

    const completedMeetings =
      this.normalizeCount(
        metrics.completedMeetings,
        'completedMeetings',
      );

    const createdOrders =
      this.normalizeCount(
        metrics.createdOrders,
        'createdOrders',
      );

    const approvedOrders =
      this.normalizeCount(
        metrics.approvedOrders,
        'approvedOrders',
      );

    const paymentQualifiedOrders =
      this.normalizeCount(
        metrics.paymentQualifiedOrders,
        'paymentQualifiedOrders',
      );

      const installationCompletedOrders =
  this.normalizeCount(
    metrics.installationCompletedOrders,
    'installationCompletedOrders',
  );

const generationStartedOrders =
  this.normalizeCount(
    metrics.generationStartedOrders,
    'generationStartedOrders',
  );

const projectCompletedOrders =
  this.normalizeCount(
    metrics.projectCompletedOrders,
    'projectCompletedOrders',
  );

const fullPaymentCompletedOrders =
  this.normalizeCount(
    metrics.fullPaymentCompletedOrders,
    'fullPaymentCompletedOrders',
  );

const projectAndPaymentCompletedOrders =
  this.normalizeCount(
    metrics.projectAndPaymentCompletedOrders,
    'projectAndPaymentCompletedOrders',
  );

    const meetingTarget =
      this.normalizeCount(
        metrics.meetingTarget ??
          settings.monthlyMeetingTarget,
        'meetingTarget',
      );

    const orderTarget =
      this.normalizeCount(
        metrics.orderTarget ??
          settings.monthlyOrderTarget,
        'orderTarget',
      );

    const meetingWeight =
      Number(settings.meetingWeight);

    const orderWeight =
      Number(settings.orderWeight);

    if (
      !Number.isFinite(meetingWeight) ||
      !Number.isFinite(orderWeight) ||
      meetingWeight < 0 ||
      orderWeight < 0 ||
      meetingWeight > 100 ||
      orderWeight > 100 ||
      Math.abs(
        meetingWeight + orderWeight - 100,
      ) > 0.000001
    ) {
      throw new BadRequestException(
        'Performance weightages must total 100%',
      );
    }

    let qualifyingOrders: number;

   switch (settings.orderQualificationMode) {
  case 'CREATED':
    qualifyingOrders = createdOrders;
    break;

  case 'APPROVED':
    qualifyingOrders = approvedOrders;
    break;

  case 'PAYMENT_THRESHOLD':
    qualifyingOrders =
      paymentQualifiedOrders;
    break;

  case 'INSTALLATION_COMPLETED':
    qualifyingOrders =
      installationCompletedOrders;
    break;

  case 'GENERATION_STARTED':
    qualifyingOrders =
      generationStartedOrders;
    break;

  case 'PROJECT_COMPLETED':
    qualifyingOrders =
      projectCompletedOrders;
    break;

  case 'FULL_PAYMENT_COMPLETED':
    qualifyingOrders =
      fullPaymentCompletedOrders;
    break;

  case 'PROJECT_AND_PAYMENT_COMPLETED':
    qualifyingOrders =
      projectAndPaymentCompletedOrders;
    break;

  default:
    throw new BadRequestException(
      'Invalid order qualification mode',
    );
}

    let meetingDenominator: number;

    switch (settings.meetingCalculationMode) {
      case 'COMPLETED_VS_ASSIGNED':
        meetingDenominator =
          assignedMeetings;
        break;

      case 'COMPLETED_VS_MONTHLY_TARGET':
        meetingDenominator =
          meetingTarget;
        break;

      default:
        throw new BadRequestException(
          'Invalid meeting calculation mode',
        );
    }

    let orderDenominator: number;

    switch (settings.orderCalculationMode) {
      case 'ORDERS_VS_COMPLETED_MEETINGS':
        orderDenominator =
          completedMeetings;
        break;

      case 'ORDERS_VS_ASSIGNED_MEETINGS':
        orderDenominator =
          assignedMeetings;
        break;

      case 'ORDERS_VS_MONTHLY_TARGET':
        orderDenominator =
          orderTarget;
        break;

      default:
        throw new BadRequestException(
          'Invalid order calculation mode',
        );
    }

    const meetingPerformance =
      this.calculatePercentage(
        completedMeetings,
        meetingDenominator,
      );

    const orderPerformance =
      this.calculatePercentage(
        qualifyingOrders,
        orderDenominator,
      );

    const weightedMeetingScore =
      meetingPerformance.percentage *
      (meetingWeight / 100);

    const weightedOrderScore =
      orderPerformance.percentage *
      (orderWeight / 100);

    const weightedScore =
      Math.min(
        100,
        Math.max(
          0,
          weightedMeetingScore +
            weightedOrderScore,
        ),
      );

    const hasSufficientData =
      (
        meetingWeight === 0 ||
        meetingPerformance.hasValidDenominator
      ) &&
      (
        orderWeight === 0 ||
        orderPerformance.hasValidDenominator
      );

    const ratingAvailable =
      settings.performanceRatingEnabled &&
      hasSufficientData;

    return {
      ratingEnabled:
        settings.performanceRatingEnabled,

      ratingAvailable,

      hasSufficientData,

    metrics: {
  assignedMeetings,
  completedMeetings,

  createdOrders,
  approvedOrders,
  paymentQualifiedOrders,

  installationCompletedOrders,
  generationStartedOrders,
  projectCompletedOrders,
  fullPaymentCompletedOrders,
  projectAndPaymentCompletedOrders,

  qualifyingOrders,
  meetingTarget,
  orderTarget,
},

      configuration: {
        meetingWeight,
        orderWeight,

        meetingCalculationMode:
          settings.meetingCalculationMode,

        orderCalculationMode:
          settings.orderCalculationMode,

        orderQualificationMode:
          settings.orderQualificationMode,

        orderPaymentThresholdPercentage:
          Number(
            settings.orderPaymentThresholdPercentage,
          ),

        ratingPeriod:
          settings.ratingPeriod,
      },

      meetingPerformance: {
        numerator: completedMeetings,
        denominator: meetingDenominator,

        rawPercentage:
          meetingPerformance.rawPercentage,

        percentage:
          this.round(
            meetingPerformance.percentage,
          ),

        hasValidDenominator:
          meetingPerformance.hasValidDenominator,

        weightedScore:
          this.round(weightedMeetingScore),
      },

      orderPerformance: {
        numerator: qualifyingOrders,
        denominator: orderDenominator,

        rawPercentage:
          orderPerformance.rawPercentage,

        percentage:
          this.round(
            orderPerformance.percentage,
          ),

        hasValidDenominator:
          orderPerformance.hasValidDenominator,

        weightedScore:
          this.round(weightedOrderScore),
      },

      totalScore:
        ratingAvailable
          ? this.round(weightedScore)
          : null,

      starRating:
        ratingAvailable
          ? this.round(weightedScore / 20)
          : null,

      maximumRating: 5,
    };
  }
}