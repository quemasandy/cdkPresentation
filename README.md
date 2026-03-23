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

## Top 5 Prácticas para una Migración Exitosa de Serverless Framework a CDK

### 1. Replica exactamente el `serverless.yml`

Tu primer objetivo es paridad 1:1 con el stack existente. No mejores, no refactorices, no agregues nada nuevo. Generá el template de CloudFormation con `serverless package` y usalo como referencia para replicar cada recurso, propiedad y configuración en CDK. Una vez que ambos templates sean equivalentes, recién ahí podés evolucionar el stack con confianza.

### 2. Preservar recursos existentes con `overrideLogicalId`

CloudFormation identifica recursos por su Logical ID. Si CDK genera un Logical ID diferente al que usaba Serverless Framework, CloudFormation interpreta que es un recurso nuevo y destruye el anterior. Usá `overrideLogicalId()` en tus constructs para que el Logical ID coincida con el del template original. Esto aplica especialmente a recursos con estado como tablas DynamoDB, buckets S3 y colas SQS. Combinalo con `RemovalPolicy.RETAIN` como red de seguridad para que, ante cualquier error, CloudFormation no elimine el recurso.

### 3. Validar todas las variables de entorno al principio (fail-fast)

Validá que todas las variables de entorno requeridas (`AWS_ACCOUNT`, `AWS_REGION`, `COGNITO_USER_POOL_ARN`, etc.) existan y sean correctas al inicio de tu `app.ts`, antes de instanciar cualquier stack. Si falta una variable, el proceso debe fallar inmediatamente con un mensaje claro. Esto evita deploys parciales donde el stack se crea a medias y queda en un estado inconsistente difícil de revertir.

### 4. Usa un single stack para facilitar la comparación

Durante la migración, mantené todos los recursos en un solo stack, igual que lo hace Serverless Framework. Esto simplifica la comparación template-a-template entre `serverless package` y `cdk synth`, y evita lidiar con dependencias cross-stack que agregan complejidad innecesaria en esta etapa. La separación en múltiples stacks es una optimización que podés hacer después de validar la paridad.

### 5. Validar con `cdk diff` antes de cada deploy

`cdk diff` muestra exactamente qué recursos se van a crear, modificar o destruir. Ejecutalo siempre antes de `cdk deploy` para detectar cambios inesperados como reemplazos de recursos (que implican downtime) o eliminaciones accidentales. En migraciones, un diff limpio y predecible es tu mejor señal de que vas por buen camino.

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
