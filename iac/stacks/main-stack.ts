import * as cdk from 'aws-cdk-lib';
import { Construct } from 'constructs';
import { StorageConstruct } from './storage/storage-construct';
import { MessagingConstruct } from './messaging/messaging-construct';
import { LambdaConstruct } from './lambda/lambda-construct';
import { ApiGatewayConstruct } from './api/api-gateway-construct';
import { MonitoringConstruct } from './monitoring/monitoring-construct';

export interface MainStackProps extends cdk.StackProps {
  stage: string;
  bucketDeploy: string;
}

export class MainStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props: MainStackProps) {
    super(scope, id, props);

    const { stage, bucketDeploy } = props;
    const serviceName = 'ecommerce-orders-api';

    const storage = new StorageConstruct(this, 'Storage', { stage });

    const messaging = new MessagingConstruct(this, 'Messaging', {
      stage,
      alertEmail: process.env.ALERT_EMAIL || 'ops@example.com',
    });

    const lambdas = new LambdaConstruct(this, 'Lambda', {
      stage,
      ordersTable: storage.ordersTable,
      catalogTable: storage.catalogTable,
      invoiceBucket: storage.invoiceBucket,
      encryptionKey: storage.encryptionKey,
      fulfillmentQueue: messaging.fulfillmentQueue,
      notificationTopic: messaging.notificationTopic,
    });

    const api = new ApiGatewayConstruct(this, 'ApiGateway', {
      stage,
      cognitoUserPoolArn: process.env.COGNITO_USER_POOL_ARN!,
      createOrderFn: lambdas.createOrderFn,
      getOrderFn: lambdas.getOrderFn,
      listOrdersFn: lambdas.listOrdersFn,
    });

    new MonitoringConstruct(this, 'Monitoring', {
      stage,
      createOrderFn: lambdas.createOrderFn,
      deadLetterQueue: messaging.deadLetterQueue,
      notificationTopic: messaging.notificationTopic,
    });

    new cdk.CfnOutput(this, 'ApiEndpoint', {
      description: 'API Gateway endpoint URL',
      value: api.api.url,
    });

    new cdk.CfnOutput(this, 'OrdersTableArn', {
      description: 'Orders DynamoDB table ARN',
      value: storage.ordersTable.tableArn,
      exportName: `${serviceName}-orders-table-arn-${stage}`,
    });

    new cdk.CfnOutput(this, 'FulfillmentQueueUrl', {
      description: 'Fulfillment SQS queue URL',
      value: messaging.fulfillmentQueue.queueUrl,
      exportName: `${serviceName}-queue-url-${stage}`,
    });

    new cdk.CfnOutput(this, 'NotificationTopicArn', {
      description: 'Notification SNS topic ARN',
      value: messaging.notificationTopic.topicArn,
      exportName: `${serviceName}-topic-arn-${stage}`,
    });

    new cdk.CfnOutput(this, 'InvoiceBucketArn', {
      description: 'Invoice S3 bucket ARN',
      value: storage.invoiceBucket.bucketArn,
    });

    new cdk.CfnOutput(this, 'ServerlessDeploymentBucketName', {
      value: bucketDeploy,
      exportName: `sls-${serviceName}-${stage}-ServerlessDeploymentBucketName`,
    });

    new cdk.CfnOutput(this, 'CreateOrderLambdaFunctionQualifiedArn', {
      value: lambdas.createOrderFn.currentVersion.functionArn,
      exportName: `sls-${serviceName}-${stage}-CreateOrderLambdaFunctionQualifiedArn`,
    });

    new cdk.CfnOutput(this, 'GetOrderLambdaFunctionQualifiedArn', {
      value: lambdas.getOrderFn.currentVersion.functionArn,
      exportName: `sls-${serviceName}-${stage}-GetOrderLambdaFunctionQualifiedArn`,
    });

    new cdk.CfnOutput(this, 'ListOrdersLambdaFunctionQualifiedArn', {
      value: lambdas.listOrdersFn.currentVersion.functionArn,
      exportName: `sls-${serviceName}-${stage}-ListOrdersLambdaFunctionQualifiedArn`,
    });

    new cdk.CfnOutput(this, 'ProcessFulfillmentLambdaFunctionQualifiedArn', {
      value: lambdas.processFulfillmentFn.currentVersion.functionArn,
      exportName: `sls-${serviceName}-${stage}-ProcessFulfillmentLambdaFunctionQualifiedArn`,
    });

    new cdk.CfnOutput(this, 'GenerateReportLambdaFunctionQualifiedArn', {
      value: lambdas.generateReportFn.currentVersion.functionArn,
      exportName: `sls-${serviceName}-${stage}-GenerateReportLambdaFunctionQualifiedArn`,
    });

    new cdk.CfnOutput(this, 'InventorySyncLambdaFunctionQualifiedArn', {
      value: lambdas.inventorySyncFn.currentVersion.functionArn,
      exportName: `sls-${serviceName}-${stage}-InventorySyncLambdaFunctionQualifiedArn`,
    });
  }
}
