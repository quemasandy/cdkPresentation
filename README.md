# E-Commerce Orders API - AWS CDK v2

Ejemplo de migración de una API serverless de e-commerce desde Serverless Framework hacia AWS CDK v2.

## Arquitectura

- **API Gateway** con autorización Cognito
- **6 Lambda Functions** (Node.js 20.x): CRUD de órdenes, fulfillment, reportes e inventario
- **DynamoDB** (Orders + Product Catalog)
- **SQS** con DLQ para procesamiento de órdenes
- **SNS** para notificaciones
- **S3** con encriptación KMS para facturas
- **CloudWatch** alarmas y métricas
- **EventBridge** para sincronización de inventario

## Requisitos

- Node.js >= 20
- AWS CDK v2
- Cuenta AWS configurada

## Setup

```bash
cp .env.example .env  # Configurar variables de entorno
cd iac && npm install
```

Variables requeridas en `.env`:

| Variable | Descripción |
|---|---|
| `AWS_ACCOUNT` | ID de cuenta AWS |
| `AWS_REGION` | Región (default: us-east-1) |
| `AWS_ENV` | Stage (dev/staging/prod) |
| `COGNITO_USER_POOL_ARN` | ARN del User Pool |
| `ALERT_EMAIL` | Email para alertas |

## Comandos útiles

### `npx serverless@3 package`

Empaqueta la aplicación usando Serverless Framework v3 **sin desplegarla**. Genera el template de CloudFormation y los artefactos (ZIPs de las Lambdas) en la carpeta `.serverless/`. Es útil para inspeccionar qué recursos crearía el framework legacy y compararlo con la salida de CDK durante la migración.

### `npx cdk synth`

Sintetiza el código CDK y genera el template de CloudFormation en la carpeta `cdk.out/`. Este es el paso previo a cualquier deploy: convierte tus constructs de TypeScript en un template declarativo de CloudFormation. Si hay errores de configuración o validación, fallarán aquí antes de tocar AWS.

### `npx cdk synth --no-staging --json > cdk-template-audit.json`

Igual que `cdk synth`, pero con dos diferencias clave:
- **`--no-staging`**: no copia los assets (código Lambda, archivos) a `cdk.out/`, generando solo el template sin artefactos. Esto hace la salida más limpia para revisión.
- **`--json`**: genera el template en formato JSON en lugar de YAML.

La salida se redirige a `cdk-template-audit.json` para poder auditar y comparar el template resultante contra el generado por Serverless Framework (`serverless package`), facilitando la validación de que la migración es equivalente.

## Deploy

```bash
cd iac
npx cdk synth   # Sintetizar template
npx cdk diff    # Ver cambios
npx cdk deploy  # Desplegar
```

## Estructura

```
iac/
├── app.ts                    # Entry point CDK
└── stacks/
    ├── main-stack.ts         # Stack principal
    ├── api/                  # API Gateway
    ├── lambda/               # Funciones Lambda
    ├── messaging/            # SQS + SNS
    ├── storage/              # DynamoDB + S3 + KMS
    └── monitoring/           # CloudWatch Alarms
src/
└── index.ts                  # Handler Lambda
serverless.yml                # Config legacy (referencia)
```
