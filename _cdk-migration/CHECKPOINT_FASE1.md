# CHECKPOINT FASE 1 - ECOMMERCE-ORDERS-API

## 1. Identidad
- **Servicio:** `ecommerce-orders-api`
- **Runtime Original:** `nodejs20.x` *(Nota: Actualizaremos a Node 24 si la infraestructura base lo requiere, pero mantendremos paridad con lo que decidas)*.
- **Handler Path:** Usa la carpeta `dist/` (ej. `dist/handlers/createOrder.handler`).
- **Empaquetado:** Individual (`individually: true`).

## 2. Configuración Base (Default)
| Propiedad | Valor |
|-----------|-------|
| Memory | 256 MB *(Sobrescrito en createOrder, processFulfillment, generateReport)* |
| Timeout | 15s *(Sobrescrito en createOrder, processFulfillment, generateReport, inventorySync)* |
| Tracing | `PassThrough` (X-Ray habilitado) |

## 3. ⚠️ DECISIONES DE ARQUITECTURA

| Decisión | Selección | Justificación |
|----------|-----------|---------------|
| **L1 vs L2** | ☑ **L2 (Function) RECOMENDADO** | El proyecto ya compila en `dist/`. Usar `Code.fromAsset('dist')` simplifica el pipeline enormemente. |
| **VPC Config** | ☑ **N/A** | No hay configuración de VPC en el template original. |
| **IAM Policy** | ☑ **IRole con JSON override múltiple** | Al usar `serverless-iam-roles-per-function`, **cada Lambda tiene su propio rol**. Copiaremos el JSON literal de cada rol desde el CFN original al CfnRole correspondiente. |
| **Cognito** | ☑ **L1 (`CfnAuthorizer` y `CfnMethod`)** | Para mantener control absoluto de los recursos de API Gateway generados por SLS. |

## 4. Logical IDs Críticos (Para `overrideLogicalId`)

⚠️ **REGLA:** APLICAR `overrideLogicalId` A TODOS ESTOS RECURSOS.

| Recurso | Logical ID en CFN |
|---------|-------------------|
| **API Gateway** | `ApiGatewayRestApi`, `ApiGatewayAuthorizer` |
| **Recursos Custom** | `OrdersTable`, `ProductCatalogTable`, `OrderFulfillmentQueue`, `OrderFulfillmentDLQ`, `DLQAlarm`, `OrderNotificationTopic`, `OrderNotificationEmailSubscription`, `InvoiceBucket`, `InvoiceEncryptionKey`, `InvoiceEncryptionKeyAlias`, `ErrorRateAlarm` |
| **Lambdas (L1 Escape Hatch)**| `CreateOrderLambdaFunction`, `GetOrderLambdaFunction`, `ListOrdersLambdaFunction`, `ProcessFulfillmentLambdaFunction`, `GenerateReportLambdaFunction`, `InventorySyncLambdaFunction` |
| **Roles IAM** | `IamRoleLambdaExecution`, `CreateOrderIamRoleLambdaExecution`, `GetOrderIamRoleLambdaExecution`, `ListOrdersIamRoleLambdaExecution`, `ProcessFulfillmentIamRoleLambdaExecution`, `GenerateReportIamRoleLambdaExecution`, `InventorySyncIamRoleLambdaExecution` |
| **Log Groups** | `CreateOrderLogGroup`, `GetOrderLogGroup`, `ListOrdersLogGroup`, `ProcessFulfillmentLogGroup`, `GenerateReportLogGroup`, `InventorySyncLogGroup` |
| **Lambda Permissions** | `CreateOrderLambdaPermissionApiGateway`, `GetOrderLambdaPermissionApiGateway`, `ListOrdersLambdaPermissionApiGateway`, `GenerateReportLambdaPermissionEventsRuleSchedule1`, `InventorySyncEventBridgeLambdaPermission1` |

❌ **NO APLICAR `overrideLogicalId` EN:**
- Ningún `AWS::Lambda::Version` (ej: `CreateOrderLambdaVersionZ5HW6biomCQDT1JLbUB9ozIW41d9Jy75SuLdBiMRs`). Aceptamos la diferencia en el `cdk diff`.

## 5. Outputs a Preservar (CRÍTICO)
El `Export Name` debe ser **idéntico** para no romper dependencias downstream.

| Output | Export Name Exacto |
|--------|--------------------|
| Deployment Bucket | `sls-ecommerce-orders-api-dev-ServerlessDeploymentBucketName` |
| Lambda Version (Create) | `sls-ecommerce-orders-api-dev-CreateOrderLambdaFunctionQualifiedArn` |
| Lambda Version (Get) | `sls-ecommerce-orders-api-dev-GetOrderLambdaFunctionQualifiedArn` |
| Lambda Version (List) | `sls-ecommerce-orders-api-dev-ListOrdersLambdaFunctionQualifiedArn` |
| Lambda Version (Fulfill) | `sls-ecommerce-orders-api-dev-ProcessFulfillmentLambdaFunctionQualifiedArn` |
| Lambda Version (Report) | `sls-ecommerce-orders-api-dev-GenerateReportLambdaFunctionQualifiedArn` |
| Lambda Version (Inventory) | `sls-ecommerce-orders-api-dev-InventorySyncLambdaFunctionQualifiedArn` |
| API URL | `sls-ecommerce-orders-api-dev-ServiceEndpoint` |
| Orders Table ARN | `ecommerce-orders-api-orders-table-arn-dev` |
| SQS Queue URL | `ecommerce-orders-api-queue-url-dev` |
| SNS Topic ARN | `ecommerce-orders-api-topic-arn-dev` |

## 6. Variables de Entorno (Requeridas en `app.ts`)
Extraídas del `serverless.yml`:
- `AWS_ACCOUNT`
- `AWS_REGION` (default: 'us-east-1')
- `AWS_ENV` / `STAGE` (default: 'dev')
- `AWS_BUCKET_DEPLOY`
- `ALERT_EMAIL`
- `COGNITO_USER_POOL_ARN`

## 7. Puntos de Atención / Dolores Detectados
- **IAM Multi-rol:** Existen 6 roles de ejecución específicos + 1 general. Cada constructo de Lambda debe instanciar su propio IAM construct o definirse localmente con su JSON inyectado.
- **Cognito Authorizer:** Presente (`ApiGatewayAuthorizer`). Los endpoints HTTP lo referencian.
- **Tracing:** Habilitado (`PassThrough`). Usar `cfnFunction.tracingConfig = { mode: 'PassThrough' }` en cada Lambda.
- **MOCK Integrations (VTL):** Las respuestas a los métodos `OPTIONS` (CORS) usan integraciones MOCK con VTL: `"application/json": "{statusCode:200}"`. Copiar como string literal.
- **Tags Customizadas:** El CFN incluye `Environment: dev`, `Project: ecommerce-platform`, `ManagedBy: serverless-framework`. Preservar exactamente igual a nivel de Stack o App.
- **DependsOn:** CFN especifica dependencias explícitas (ej: Lambda depende del LogGroup y de su Rol IAM). Debemos usar `.addDependency()` rigurosamente.

## 8. Dependencias
**A ELIMINAR (`npm uninstall ...`):**
- `serverless`
- `serverless-iam-roles-per-function` (La filosofía modular de CDK y la inyección directa de JSON reemplaza este plugin).

**A CONSERVAR:**
- `serverless-plugin-tracing`
- `serverless-plugin-resource-tagging`
- `serverless-plugin-utils`