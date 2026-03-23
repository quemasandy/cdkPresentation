import { Construct } from 'constructs';
import * as cdk from 'aws-cdk-lib';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as subscriptions from 'aws-cdk-lib/aws-sns-subscriptions';
import * as kms from 'aws-cdk-lib/aws-kms';

export interface MessagingConstructProps {
  stage: string;
  alertEmail: string;
}

export class MessagingConstruct extends Construct {
  public readonly fulfillmentQueue: sqs.Queue;
  public readonly deadLetterQueue: sqs.Queue;
  public readonly notificationTopic: sns.Topic;

  constructor(scope: Construct, id: string, props: MessagingConstructProps) {
    super(scope, id);

    const { stage, alertEmail } = props;

    this.deadLetterQueue = new sqs.Queue(this, 'OrderFulfillmentDLQ', {
      queueName: `order-fulfillment-dlq-${stage}`,
      retentionPeriod: cdk.Duration.days(14),
      encryption: sqs.QueueEncryption.SQS_MANAGED,
    });
    (this.deadLetterQueue.node.defaultChild as sqs.CfnQueue).overrideLogicalId('OrderFulfillmentDLQ');

    this.fulfillmentQueue = new sqs.Queue(this, 'OrderFulfillmentQueue', {
      queueName: `order-fulfillment-${stage}`,
      visibilityTimeout: cdk.Duration.seconds(360),
      retentionPeriod: cdk.Duration.days(14),
      receiveMessageWaitTime: cdk.Duration.seconds(20),
      encryption: sqs.QueueEncryption.SQS_MANAGED,
      deadLetterQueue: {
        queue: this.deadLetterQueue,
        maxReceiveCount: 3,
      },
    });
    (this.fulfillmentQueue.node.defaultChild as sqs.CfnQueue).overrideLogicalId('OrderFulfillmentQueue');

    this.notificationTopic = new sns.Topic(this, 'OrderNotificationTopic', {
      topicName: `order-notifications-${stage}`,
      masterKey: kms.Alias.fromAliasName(this, 'SnsKey', 'alias/aws/sns'),
    });
    (this.notificationTopic.node.defaultChild as sns.CfnTopic).overrideLogicalId('OrderNotificationTopic');

    const emailSub = this.notificationTopic.addSubscription(
      new subscriptions.EmailSubscription(alertEmail),
    );
    const cfnSub = emailSub.node.defaultChild as sns.CfnSubscription;
    if (cfnSub) {
      cfnSub.overrideLogicalId('OrderNotificationEmailSubscription');
    }
  }
}
