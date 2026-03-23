import { Construct } from 'constructs';
import * as cdk from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as s3 from 'aws-cdk-lib/aws-s3';
import * as kms from 'aws-cdk-lib/aws-kms';

export interface StorageConstructProps {
  stage: string;
}

export class StorageConstruct extends Construct {
  public readonly ordersTable: dynamodb.Table;
  public readonly catalogTable: dynamodb.Table;
  public readonly invoiceBucket: s3.Bucket;
  public readonly encryptionKey: kms.Key;

  constructor(scope: Construct, id: string, props: StorageConstructProps) {
    super(scope, id);

    const { stage } = props;
    const serviceName = 'ecommerce-orders-api';

    this.ordersTable = new dynamodb.Table(this, 'OrdersTable', {
      tableName: `orders-${stage}`,
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      pointInTimeRecovery: true,
      encryption: dynamodb.TableEncryption.AWS_MANAGED,
      stream: dynamodb.StreamViewType.NEW_AND_OLD_IMAGES,
      removalPolicy: cdk.RemovalPolicy.RETAIN,
    });
    (this.ordersTable.node.defaultChild as dynamodb.CfnTable).overrideLogicalId('OrdersTable');

    this.ordersTable.addGlobalSecondaryIndex({
      indexName: 'StatusIndex',
      partitionKey: { name: 'GSI1PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'GSI1SK', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
    });

    this.catalogTable = new dynamodb.Table(this, 'ProductCatalogTable', {
      tableName: `product-catalog-${stage}`,
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      partitionKey: { name: 'productId', type: dynamodb.AttributeType.STRING },
    });
    (this.catalogTable.node.defaultChild as dynamodb.CfnTable).overrideLogicalId('ProductCatalogTable');

    this.encryptionKey = new kms.Key(this, 'InvoiceEncryptionKey', {
      description: 'Encryption key for order invoices',
      enableKeyRotation: true,
    });
    const cfnKey = this.encryptionKey.node.defaultChild as kms.CfnKey;
    cfnKey.overrideLogicalId('InvoiceEncryptionKey');

    const keyAlias = new kms.Alias(this, 'InvoiceEncryptionKeyAlias', {
      aliasName: `${serviceName}-invoices-${stage}`,
      targetKey: this.encryptionKey,
    });
    (keyAlias.node.defaultChild as kms.CfnAlias).overrideLogicalId('InvoiceEncryptionKeyAlias');

    this.invoiceBucket = new s3.Bucket(this, 'InvoiceBucket', {
      bucketName: `order-invoices-${cdk.Aws.ACCOUNT_ID}-${stage}`,
      encryption: s3.BucketEncryption.KMS,
      encryptionKey: this.encryptionKey,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      versioned: true,
      lifecycleRules: [
        {
          id: 'ArchiveOldInvoices',
          enabled: true,
          transitions: [
            {
              storageClass: s3.StorageClass.GLACIER,
              transitionAfter: cdk.Duration.days(90),
            },
          ],
          expiration: cdk.Duration.days(2555),
        },
        {
          id: 'CleanupIncompleteUploads',
          enabled: true,
          abortIncompleteMultipartUploadAfter: cdk.Duration.days(1),
        },
      ],
    });
    (this.invoiceBucket.node.defaultChild as s3.CfnBucket).overrideLogicalId('InvoiceBucket');
  }
}
