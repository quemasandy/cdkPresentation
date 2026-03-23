import * as path from 'path';
import { Construct } from 'constructs';
import * as cdk from 'aws-cdk-lib';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as kms from 'aws-cdk-lib/aws-kms';
import * as events from 'aws-cdk-lib/aws-events';
import * as targets from 'aws-cdk-lib/aws-events-targets';
import * as lambdaEventSources from 'aws-cdk-lib/aws-lambda-event-sources';

export interface LambdaConstructProps {
  stage: string;
  ordersTable: dynamodb.Table;
  catalogTable: dynamodb.Table;
  invoiceBucket: s3.Bucket;
  encryptionKey: kms.Key;
  fulfillmentQueue: sqs.Queue;
  notificationTopic: sns.Topic;
}

interface FunctionConfig {
  constructId: string;
  logicalId: string;
  functionName: string;
  handler: string;
  memorySize: number;
  timeout: number;
  reservedConcurrency?: number;
  logGroupLogicalId: string;
  roleLogicalId: string;
  policyStatements: Record<string, unknown>[];
}

export class LambdaConstruct extends Construct {
  public readonly createOrderFn: lambda.Function;
  public readonly getOrderFn: lambda.Function;
  public readonly listOrdersFn: lambda.Function;
  public readonly processFulfillmentFn: lambda.Function;
  public readonly generateReportFn: lambda.Function;
  public readonly inventorySyncFn: lambda.Function;

  constructor(scope: Construct, id: string, props: LambdaConstructProps) {
    super(scope, id);

    const {
      stage,
      ordersTable,
      catalogTable,
      invoiceBucket,
      encryptionKey,
      fulfillmentQueue,
      notificationTopic,
    } = props;

    const serviceName = 'ecommerce-orders-api';

    const sharedEnvironment: Record<string, string> = {
      STAGE: stage,
      ORDERS_TABLE: ordersTable.tableName,
      CATALOG_TABLE: catalogTable.tableName,
      FULFILLMENT_QUEUE_URL: fulfillmentQueue.queueUrl,
      NOTIFICATION_TOPIC_ARN: notificationTopic.topicArn,
      INVOICE_BUCKET: invoiceBucket.bucketName,
    };

    this.createOrderFn = this.createFunction({
      constructId: 'CreateOrderFn',
      logicalId: 'CreateOrderLambdaFunction',
      functionName: `${serviceName}-create-${stage}`,
      handler: 'handlers/createOrder.handler',
      memorySize: 512,
      timeout: 10,
      logGroupLogicalId: 'CreateOrderLogGroup',
      roleLogicalId: 'CreateOrderIamRoleLambdaExecution',
      policyStatements: [
        {
          Effect: 'Allow',
          Action: ['dynamodb:PutItem'],
          Resource: [ordersTable.tableArn],
        },
        {
          Effect: 'Allow',
          Action: ['dynamodb:GetItem'],
          Resource: [catalogTable.tableArn],
        },
        {
          Effect: 'Allow',
          Action: ['sqs:SendMessage'],
          Resource: [fulfillmentQueue.queueArn],
        },
        {
          Effect: 'Allow',
          Action: ['sns:Publish'],
          Resource: [notificationTopic.topicArn],
        },
      ],
    }, sharedEnvironment);

    this.getOrderFn = this.createFunction({
      constructId: 'GetOrderFn',
      logicalId: 'GetOrderLambdaFunction',
      functionName: `${serviceName}-get-${stage}`,
      handler: 'handlers/getOrder.handler',
      memorySize: 256,
      timeout: 15,
      logGroupLogicalId: 'GetOrderLogGroup',
      roleLogicalId: 'GetOrderIamRoleLambdaExecution',
      policyStatements: [
        {
          Effect: 'Allow',
          Action: ['dynamodb:GetItem', 'dynamodb:Query'],
          Resource: [
            ordersTable.tableArn,
            `${ordersTable.tableArn}/index/*`,
          ],
        },
      ],
    }, sharedEnvironment);

    this.listOrdersFn = this.createFunction({
      constructId: 'ListOrdersFn',
      logicalId: 'ListOrdersLambdaFunction',
      functionName: `${serviceName}-list-${stage}`,
      handler: 'handlers/listOrders.handler',
      memorySize: 256,
      timeout: 15,
      logGroupLogicalId: 'ListOrdersLogGroup',
      roleLogicalId: 'ListOrdersIamRoleLambdaExecution',
      policyStatements: [
        {
          Effect: 'Allow',
          Action: ['dynamodb:Query', 'dynamodb:Scan'],
          Resource: [
            ordersTable.tableArn,
            `${ordersTable.tableArn}/index/StatusIndex`,
          ],
        },
      ],
    }, sharedEnvironment);

    this.processFulfillmentFn = this.createFunction({
      constructId: 'ProcessFulfillmentFn',
      logicalId: 'ProcessFulfillmentLambdaFunction',
      functionName: `${serviceName}-fulfill-${stage}`,
      handler: 'handlers/processFulfillment.handler',
      memorySize: 1024,
      timeout: 60,
      reservedConcurrency: 10,
      logGroupLogicalId: 'ProcessFulfillmentLogGroup',
      roleLogicalId: 'ProcessFulfillmentIamRoleLambdaExecution',
      policyStatements: [
        {
          Effect: 'Allow',
          Action: ['dynamodb:UpdateItem', 'dynamodb:GetItem'],
          Resource: [ordersTable.tableArn],
        },
        {
          Effect: 'Allow',
          Action: ['s3:PutObject'],
          Resource: [`${invoiceBucket.bucketArn}/*`],
        },
        {
          Effect: 'Allow',
          Action: ['kms:GenerateDataKey', 'kms:Decrypt'],
          Resource: [encryptionKey.keyArn],
        },
        {
          Effect: 'Allow',
          Action: ['sns:Publish'],
          Resource: [notificationTopic.topicArn],
        },
        {
          Effect: 'Allow',
          Action: [
            'sqs:ReceiveMessage',
            'sqs:DeleteMessage',
            'sqs:GetQueueAttributes',
          ],
          Resource: [fulfillmentQueue.queueArn],
        },
      ],
    }, sharedEnvironment);

    this.processFulfillmentFn.addEventSource(
      new lambdaEventSources.SqsEventSource(fulfillmentQueue, {
        batchSize: 5,
        maxBatchingWindow: cdk.Duration.seconds(30),
        reportBatchItemFailures: true,
      }),
    );

    this.generateReportFn = this.createFunction({
      constructId: 'GenerateReportFn',
      logicalId: 'GenerateReportLambdaFunction',
      functionName: `${serviceName}-report-${stage}`,
      handler: 'handlers/generateReport.handler',
      memorySize: 2048,
      timeout: 300,
      logGroupLogicalId: 'GenerateReportLogGroup',
      roleLogicalId: 'GenerateReportIamRoleLambdaExecution',
      policyStatements: [
        {
          Effect: 'Allow',
          Action: ['dynamodb:Query', 'dynamodb:Scan'],
          Resource: [
            ordersTable.tableArn,
            `${ordersTable.tableArn}/index/*`,
          ],
        },
        {
          Effect: 'Allow',
          Action: ['s3:PutObject'],
          Resource: [`${invoiceBucket.bucketArn}/reports/*`],
        },
        {
          Effect: 'Allow',
          Action: ['ses:SendEmail'],
          Resource: ['*'],
          Condition: {
            StringEquals: {
              'ses:FromAddress': 'reports@example.com',
            },
          },
        },
      ],
    }, sharedEnvironment);

    new events.Rule(this, 'DailyReportSchedule', {
      ruleName: `${serviceName}-daily-report-${stage}`,
      schedule: events.Schedule.cron({ hour: '6', minute: '0' }),
      targets: [
        new targets.LambdaFunction(this.generateReportFn, {
          event: events.RuleTargetInput.fromObject({ reportType: 'daily_summary' }),
        }),
      ],
    });

    this.inventorySyncFn = this.createFunction({
      constructId: 'InventorySyncFn',
      logicalId: 'InventorySyncLambdaFunction',
      functionName: `${serviceName}-inventory-${stage}`,
      handler: 'handlers/inventorySync.handler',
      memorySize: 256,
      timeout: 30,
      logGroupLogicalId: 'InventorySyncLogGroup',
      roleLogicalId: 'InventorySyncIamRoleLambdaExecution',
      policyStatements: [
        {
          Effect: 'Allow',
          Action: ['dynamodb:UpdateItem', 'dynamodb:BatchWriteItem'],
          Resource: [catalogTable.tableArn],
        },
        {
          Effect: 'Allow',
          Action: ['sns:Publish'],
          Resource: [notificationTopic.topicArn],
        },
      ],
    }, sharedEnvironment);

    new events.Rule(this, 'InventoryEventRule', {
      ruleName: `${serviceName}-inventory-sync-${stage}`,
      eventPattern: {
        source: ['inventory.warehouse'],
        detailType: ['StockUpdated', 'StockDepleted'],
      },
      targets: [new targets.LambdaFunction(this.inventorySyncFn)],
    });
  }

  private createFunction(
    config: FunctionConfig,
    environment: Record<string, string>,
  ): lambda.Function {
    const role = new iam.Role(this, `${config.constructId}Role`, {
      assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
    });
    const cfnRole = role.node.defaultChild as iam.CfnRole;
    cfnRole.overrideLogicalId(config.roleLogicalId);

    cfnRole.policies = [{
      policyName: `${config.functionName}-policy`,
      policyDocument: {
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Action: [
              'logs:CreateLogStream',
              'logs:CreateLogGroup',
              'logs:PutLogEvents',
            ],
            Resource: [
              `arn:aws:logs:${cdk.Aws.REGION}:${cdk.Aws.ACCOUNT_ID}:log-group:/aws/lambda/${config.functionName}:*`,
            ],
          },
          {
            Effect: 'Allow',
            Action: [
              'xray:PutTraceSegments',
              'xray:PutTelemetryRecords',
            ],
            Resource: ['*'],
          },
          ...config.policyStatements,
        ],
      },
    }];

    const logGroup = new logs.LogGroup(this, `${config.constructId}LogGroup`, {
      logGroupName: `/aws/lambda/${config.functionName}`,
      retention: logs.RetentionDays.ONE_MONTH,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });
    const cfnLogGroup = logGroup.node.defaultChild as logs.CfnLogGroup;
    cfnLogGroup.overrideLogicalId(config.logGroupLogicalId);

    const fn = new lambda.Function(this, config.constructId, {
      functionName: config.functionName,
      runtime: lambda.Runtime.NODEJS_20_X,
      handler: config.handler,
      code: lambda.Code.fromAsset(path.join(__dirname, '..', '..', '..', 'dist')),
      memorySize: config.memorySize,
      timeout: cdk.Duration.seconds(config.timeout),
      architecture: lambda.Architecture.ARM_64,
      role,
      logGroup,
      environment,
      ...(config.reservedConcurrency !== undefined && {
        reservedConcurrentExecutions: config.reservedConcurrency,
      }),
    });

    const cfnFunction = fn.node.defaultChild as lambda.CfnFunction;
    cfnFunction.overrideLogicalId(config.logicalId);
    cfnFunction.tracingConfig = { mode: 'Active' };
    cfnFunction.addPropertyDeletionOverride('LoggingConfig');
    cfnFunction.addDependency(cfnLogGroup);

    return fn;
  }
}
