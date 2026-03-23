import { Construct } from 'constructs';
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as lambda from 'aws-cdk-lib/aws-lambda';

export interface ApiGatewayConstructProps {
  stage: string;
  cognitoUserPoolArn: string;
  createOrderFn: lambda.Function;
  getOrderFn: lambda.Function;
  listOrdersFn: lambda.Function;
}

export class ApiGatewayConstruct extends Construct {
  public readonly api: apigateway.RestApi;

  constructor(scope: Construct, id: string, props: ApiGatewayConstructProps) {
    super(scope, id);

    const { stage, cognitoUserPoolArn, createOrderFn, getOrderFn, listOrdersFn } = props;
    const serviceName = 'ecommerce-orders-api';

    this.api = new apigateway.RestApi(this, 'OrdersApi', {
      restApiName: `${serviceName}-${stage}`,
      minimumCompressionSize: 1024,
      deployOptions: {
        stageName: stage,
        tracingEnabled: true,
      },
      defaultCorsPreflightOptions: {
        allowOrigins: apigateway.Cors.ALL_ORIGINS,
        allowMethods: ['GET', 'POST', 'OPTIONS'],
        allowHeaders: ['Content-Type', 'Authorization'],
      },
    });

    const userPool = cognito.UserPool.fromUserPoolArn(this, 'UserPool', cognitoUserPoolArn);

    const authorizer = new apigateway.CognitoUserPoolsAuthorizer(this, 'CognitoAuthorizer', {
      authorizerName: `${serviceName}-cognito-${stage}`,
      cognitoUserPools: [userPool],
    });
    const cfnAuthorizer = authorizer.node.defaultChild as apigateway.CfnAuthorizer;
    if (cfnAuthorizer) {
      cfnAuthorizer.overrideLogicalId('ApiGatewayAuthorizer');
    }

    const authMethodOptions: apigateway.MethodOptions = {
      authorizer,
      authorizationType: apigateway.AuthorizationType.COGNITO,
    };

    const ordersResource = this.api.root.addResource('orders');

    ordersResource.addMethod(
      'POST',
      new apigateway.LambdaIntegration(createOrderFn),
      authMethodOptions,
    );

    ordersResource.addMethod(
      'GET',
      new apigateway.LambdaIntegration(listOrdersFn),
      authMethodOptions,
    );

    const orderByIdResource = ordersResource.addResource('{orderId}');

    orderByIdResource.addMethod(
      'GET',
      new apigateway.LambdaIntegration(getOrderFn),
      authMethodOptions,
    );

    this.addGatewayResponses();
  }

  private addGatewayResponses() {
    const responseHeaders: Record<string, string> = {
      'Access-Control-Allow-Origin': "'*'",
      'Access-Control-Allow-Headers': "'Content-Type,Authorization'",
      'Access-Control-Allow-Methods': "'GET,POST,OPTIONS'",
    };

    const response4xx = this.api.addGatewayResponse('GatewayResponseDefault4XX', {
      type: apigateway.ResponseType.DEFAULT_4XX,
      responseHeaders,
    });
    const cfn4xx = response4xx.node.defaultChild as apigateway.CfnGatewayResponse;
    if (cfn4xx) {
      cfn4xx.overrideLogicalId('GatewayResponseDefault4XX');
    }

    const response5xx = this.api.addGatewayResponse('GatewayResponseDefault5XX', {
      type: apigateway.ResponseType.DEFAULT_5XX,
      responseHeaders,
    });
    const cfn5xx = response5xx.node.defaultChild as apigateway.CfnGatewayResponse;
    if (cfn5xx) {
      cfn5xx.overrideLogicalId('GatewayResponseDefault5XX');
    }
  }
}
