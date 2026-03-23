import { Construct } from 'constructs';
import * as cdk from 'aws-cdk-lib';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as actions from 'aws-cdk-lib/aws-cloudwatch-actions';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import * as sns from 'aws-cdk-lib/aws-sns';

export interface MonitoringConstructProps {
  stage: string;
  createOrderFn: lambda.Function;
  deadLetterQueue: sqs.Queue;
  notificationTopic: sns.Topic;
}

export class MonitoringConstruct extends Construct {
  constructor(scope: Construct, id: string, props: MonitoringConstructProps) {
    super(scope, id);

    const { stage, createOrderFn, deadLetterQueue, notificationTopic } = props;
    const serviceName = 'ecommerce-orders-api';
    const snsAction = new actions.SnsAction(notificationTopic);

    const dlqAlarm = new cloudwatch.Alarm(this, 'DLQAlarm', {
      alarmName: `${serviceName}-dlq-messages-${stage}`,
      alarmDescription: 'Messages in fulfillment dead letter queue',
      metric: deadLetterQueue.metricApproximateNumberOfMessagesVisible({
        period: cdk.Duration.minutes(5),
        statistic: 'Sum',
      }),
      threshold: 1,
      evaluationPeriods: 1,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
    });
    (dlqAlarm.node.defaultChild as cloudwatch.CfnAlarm).overrideLogicalId('DLQAlarm');
    dlqAlarm.addAlarmAction(snsAction);

    const errorRateAlarm = new cloudwatch.Alarm(this, 'ErrorRateAlarm', {
      alarmName: `${serviceName}-error-rate-${stage}`,
      alarmDescription: 'Lambda error rate exceeds 5%',
      metric: createOrderFn.metricErrors({
        period: cdk.Duration.minutes(5),
        statistic: 'Sum',
      }),
      threshold: 5,
      evaluationPeriods: 3,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_THRESHOLD,
      treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
    });
    (errorRateAlarm.node.defaultChild as cloudwatch.CfnAlarm).overrideLogicalId('ErrorRateAlarm');
    errorRateAlarm.addAlarmAction(snsAction);
  }
}
