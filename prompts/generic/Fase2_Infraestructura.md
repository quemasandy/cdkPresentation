@_cdk-migration/CHECKPOINT_FASE1.md

# FASE 2: INFRAESTRUCTURA CDK - GUIA GENERICA

## REGLA #1: serverless.yml ES LA FUENTE UNICA DE VERDAD
Ante cualquier duda: consultar `serverless.yml`, no asumir.

## REGLAS CRITICAS

### 1. iac/app.ts (Linea 1 OBLIGATORIA)
```typescript
import 'dotenv/config';  // OBLIGATORIO primera linea
import * as cdk from 'aws-cdk-lib';
import { MainStack } from '../stacks/main-stack';

// Detectar variables requeridas del CHECKPOINT_FASE1
const requiredEnvVars = [
  'AWS_ACCOUNT',
  'AWS_REGION',
  // ... agregar TODAS las variables detectadas en Fase 1
];
const missingVars = requiredEnvVars.filter(v => !process.env[v]);
if (missingVars.length > 0) {
  console.error('Variables faltantes:', missingVars);
  process.exit(1);
}
```

### 2. NO usar `cdk init` - Crear estructura manual
### 3. `npm run build` OBLIGATORIO antes de cualquier comando CDK

---

## ESTRATEGIA: L2 + ESCAPE HATCHES (RECOMENDADO)

**L2 por defecto** -> Type-safe, deployment automatico, menos verboso
**L1 solo si:** Pipeline requiere S3 manual o IAM ultra-complejo

---

## PATRONES CRITICOS

### Patron 1: IAM Role (CRITICO)

**REGLA DE ORO:** Copiar policy inline TAL CUAL del template CloudFormation original.

**PROHIBIDO:**
- `role.addToPolicy()` -> Genera JSON diferente al SLS
- Simplificar `["x"]` -> `"x"` (respetar arrays vs strings exactos)

#### L2 + Override (RECOMENDADO)
```typescript
import * as iam from 'aws-cdk-lib/aws-iam';

const lambdaRole = new iam.Role(this, 'LambdaRole', {
  assumedBy: new iam.ServicePrincipal('lambda.amazonaws.com'),
});

const cfnRole = lambdaRole.node.defaultChild as iam.CfnRole;
cfnRole.overrideLogicalId('IamRoleLambdaExecution'); // ID exacto del SLS template

// COPIAR JSON LITERAL del template SLS
cfnRole.policies = [{
  policyName: 'service-policy', // Nombre exacto del SLS
  policyDocument: {
    Version: '2012-10-17',
    Statement: [/* COPIAR EXACTO DEL TEMPLATE SLS */]
  }
}];
```

**Verificacion:** El diff de IAM debe mostrar 0 cambios. Si hay cambios, comparar JSON caracter por caracter.

---

### Patron 2: Lambda Function (CRITICO)

#### L2 + Escape Hatches (RECOMENDADO)
```typescript
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as cdk from 'aws-cdk-lib';

const fn = new lambda.Function(this, 'Function', {
  functionName: `${config.serviceName}-${config.envName}`,
  runtime: lambda.Runtime.NODEJS_XX_X,    // Version objetivo del proyecto
  handler: 'index.handler',               // Limpio, relativo al asset
  code: lambda.Code.fromAsset('<build_dir>'), // NUNCA usar '.' (todo el proyecto)
  timeout: cdk.Duration.seconds(config.timeout),
  memorySize: config.memorySize,
  reservedConcurrentExecutions: config.reservedConcurrency, // Si aplica
  role: lambdaRole,
  logGroup: logGroup,
  environment: { /* Variables EXACTAS del serverless.yml */ },
});

const cfnFunction = fn.node.defaultChild as lambda.CfnFunction;
cfnFunction.overrideLogicalId('FuncLambdaFunction'); // ID del SLS template
cfnFunction.tracingConfig = { mode: 'PassThrough' }; // Valor del SLS template
cfnFunction.addPropertyDeletionOverride('LoggingConfig'); // Si SLS no lo tiene
cfnFunction.addDependency(cfnLogGroup); // Replicar dependencia de SLS
```

**Regla de Asset Path:**
| serverless.yml | CDK handler | CDK asset |
|---------------|-------------|-----------|
| `handler: dist/index.handler` | `'index.handler'` | `'dist'` |
| `handler: build/index.handler` | `'index.handler'` | `'build'` |
| `handler: src/handlers/main.handler` | `'main.handler'` | `'src/handlers'` |

**ANTI-PATRON (NUNCA USAR):**
```typescript
// INCORRECTO - Empaqueta TODO el directorio del proyecto
code: lambda.Code.fromAsset('.')
```

---

### Patron 2.1: VPC Config (Si aplica)

**UNICA SOLUCION VALIDA:** Configuracion directa en `cfnFunction.vpcConfig`

```typescript
// Crear funcion SIN vpc/vpcSubnets/securityGroups en L2
const fn = new lambda.Function(this, 'Function', { /* ... sin VPC ... */ });

const cfnFunction = fn.node.defaultChild as lambda.CfnFunction;
cfnFunction.vpcConfig = {
  securityGroupIds: config.securityGroupIds,
  subnetIds: config.subnetIds,
};
```

**ANTI-PATRON:**
```typescript
// INCORRECTO - Genera warnings de route tables
const vpc = ec2.Vpc.fromVpcAttributes(this, 'Vpc', { /* ... */ });
```

---

### Patron 2.2: Fn.* Helpers para Intrinsics

**NUNCA usar objetos raw con type casting**

```typescript
import { Fn } from 'aws-cdk-lib';

// INCORRECTO
resourceId: { Ref: 'ApiGatewayResource' } as unknown as string,

// CORRECTO
resourceId: Fn.ref('ApiGatewayResource'),
uri: Fn.sub(`arn:aws:apigateway:\${AWS::Region}:lambda:path/...`),
functionArn: Fn.getAtt('FuncLambdaFunction', 'Arn').toString(),
```

| CloudFormation | CDK Fn Helper |
|----------------|---------------|
| `{ Ref: 'LogicalId' }` | `Fn.ref('LogicalId')` |
| `{ Fn::Sub: '...' }` | `Fn.sub('...')` |
| `{ Fn::GetAtt: ['Id', 'Attr'] }` | `Fn.getAtt('Id', 'Attr').toString()` |

---

### Patron 3: Tracing (CRITICO)

```typescript
// PROHIBIDO - Crea Policy separada
const fn = new lambda.Function(this, 'Fn', {
  tracing: lambda.Tracing.PASS_THROUGH,  // NO USAR
});

// CORRECTO - Escape hatch L1
const cfnFunction = fn.node.defaultChild as lambda.CfnFunction;
cfnFunction.tracingConfig = { mode: 'PassThrough' }; // Valor del template SLS
```

---

### Patron 4: LogGroup Moderno

```typescript
const logGroup = new logs.LogGroup(this, 'LambdaLogGroup', {
  logGroupName: `/aws/lambda/${functionName}`, // Nombre exacto de SLS
  retention: logRetentionDays as logs.RetentionDays,
  removalPolicy: cdk.RemovalPolicy.RETAIN,
});

const cfnLogGroup = logGroup.node.defaultChild as logs.CfnLogGroup;
cfnLogGroup.overrideLogicalId('FuncLogGroup'); // ID exacto del SLS

const fn = new lambda.Function(this, 'Function', {
  logGroup: logGroup,
});
```

---

### Patron 5: Lambda Permission con SourceArn Especifico

```typescript
const permission = new lambda.CfnPermission(this, 'LambdaPermission', {
  action: 'lambda:InvokeFunction',
  functionName: fn.functionArn,
  principal: 'apigateway.amazonaws.com',
  sourceArn: `arn:aws:execute-api:${region}:${account}:${restApiId}/*`
});
permission.overrideLogicalId('FuncLambdaPermissionApiGateway'); // ID del SLS
```

---

### Patron 6: EventInvokeConfig (Si aplica)

```typescript
const eventInvokeConfig = new lambda.CfnEventInvokeConfig(this, 'FuncLambdaEvConf', {
  functionName: fn.functionName,
  qualifier: '$LATEST',
  maximumRetryAttempts: 1, // Valor del serverless.yml
  destinationConfig: {},   // SLS incluye objeto vacio
});
eventInvokeConfig.overrideLogicalId('FuncLambdaEvConf'); // ID del SLS
eventInvokeConfig.addDependency(cfnFunction);
```

---

### Patron 7: VTL Templates (Si aplica)

```typescript
// CRITICO: Trailing newline antes del backtick
const requestTemplate = `{
  "body" : "$util.escapeJavaScript($input.body)"
}
`;  // Linea vacia ANTES del backtick = trailing newline
```

---

## OUTPUTS CRITICOS

### Patron 8: Lambda Version Output

**IMPORTANTE:** SLS genera IDs aleatorios, CDK usa hash del asset -> `cdk diff` SIEMPRE mostrara diferencia -> **ES ACEPTABLE**

**REGLA:** `ExportName` DEBE ser identico para no romper stacks dependientes.

#### L2 (Function) -- RECOMENDADO
```typescript
new cdk.CfnOutput(this, 'FuncLambdaFunctionQualifiedArn', {
  value: fn.currentVersion.functionArn,
  exportName: 'EXPORT_NAME_EXACTO_DEL_TEMPLATE_SLS', // Extraer del template
});
```

#### L1 (CfnFunction)
```typescript
const lambdaVersion = new lambda.CfnVersion(this, 'FuncLambdaVersion', {
  functionName: cfnFunction.ref,
});
new cdk.CfnOutput(this, 'FuncLambdaFunctionQualifiedArn', {
  value: lambdaVersion.ref,
  exportName: 'EXPORT_NAME_EXACTO_DEL_TEMPLATE_SLS',
});
```

---

### Patron 9: Deployment Bucket Output (Si existe en SLS)

```typescript
// Solo si el template SLS tiene ServerlessDeploymentBucketName como Output
new cdk.CfnOutput(this, 'ServerlessDeploymentBucketName', {
  value: config.bucketDeploy,
  exportName: 'EXPORT_NAME_EXACTO_DEL_TEMPLATE_SLS',
});
```

---

### Patron 10: Tags Exactos

```typescript
// Usar valores EXACTOS del template SLS (documentados en CHECKPOINT_FASE1)
cdk.Tags.of(app).add('TagKey', 'TagValue'); // Copiar cada tag del SLS
```

---

### Patron 11: EventBridge API Destinations (Si aplica)

```typescript
const connection = new events.CfnConnection(this, 'ExternalApiConnection', {
  authorizationType: 'API_KEY',
  authParameters: { /* ... */ }
});
connection.overrideLogicalId('LogicalIdDelSLS');

const apiDestination = new events.CfnApiDestination(this, 'ExternalApiDestination', {
  connectionArn: connection.attrArn,
  httpMethod: 'POST',
  invocationEndpoint: endpoint
});
apiDestination.overrideLogicalId('LogicalIdDelSLS');
```

---

## DIFERENCIAS ACEPTABLES EN `cdk diff`

| Diferencia | Razon | Accion |
|------------|-------|--------|
| `aws:cdk:path` en Metadata | CDK interno | Ignorar |
| Orden de Tags | CDK ordena alfabeticamente | Ignorar si Key/Value coinciden |
| Lambda Version Logical ID | Hash impredecible | Aceptable - preservar ExportName |
| `SourceArn` estructura | SLS usa `Fn::Sub`, CDK usa `Fn::Join` | Aceptable si mismo recurso |
| `Service: ["x"]` vs `"x"` | Semanticamente identicos | Aceptable (benigno) |
| LogGroup `[~]` modificacion | Tags/retention sin recrear | Bueno |

**Cambio semantico = 0? -> Cosmetico -> Aceptable**

---

## ERRORES COMUNES

| Error | Impacto | Solucion |
|-------|---------|----------|
| `fromAsset('.')` | Paquete enorme | `fromAsset('<build_dir>')` |
| `fromVpcAttributes()` | Warnings falsos positivos | `cfnFunction.vpcConfig` directa |
| LogGroup sin override | RECREACION = Perdida logs | `cfnLogGroup.overrideLogicalId()` |
| Lambda Permission wildcard | SEGURIDAD | Usar REST API ID especifico en SourceArn |
| `addToPolicy()` IAM | Policy separada | `cfnRole.policies = [...]` |
| `tracing` property L2 | Policy separada | `cfnFunction.tracingConfig` |
| VTL sin trailing newline | JSON diferente | Linea vacia antes de backtick |

---

## MODIFICACIONES package.json

### 1. Dependencias CDK (AGREGAR - MISMA VERSION)
```json
{
  "devDependencies": {
    "aws-cdk": "^2.x.x",
    "aws-cdk-lib": "^2.x.x",
    "constructs": "^10.x.x",
    "dotenv": "^16.x.x"
  }
}
```
**CRITICO:** `aws-cdk` y `aws-cdk-lib` DEBEN tener la MISMA version. Usar la ultima estable.

### 2. Dependencias Serverless a EVALUAR
Revisar cada plugin `serverless-*` y decidir:

| Criterio | Accion |
|----------|--------|
| Plugin solo necesario para `sls deploy` | ELIMINAR |
| Plugin modifica CloudFormation template (ej: tagging, tracing) | EVALUAR si CDK tiene equivalente |
| Plugin usado en runtime | CONSERVAR |

### 3. Dependencias sin Uso (Codigo Muerto)
```bash
# Verificar si un paquete se usa en algun script o codigo
grep -r "nombre-paquete" package.json src/ scripts/
```
Si no hay referencias -> seguro eliminar.

### 4. Actualizaciones de Seguridad
```bash
npm audit
npm outdated
```
Actualizar en este orden:
1. TypeScript primero (base para otros paquetes)
2. Test framework (jest, ts-jest, @types/jest) juntos
3. Linting (@typescript-eslint/*) juntos
4. Dependencias con vulnerabilidades HIGH/CRITICAL
5. Build tools (esbuild, etc.)

**Validacion post-actualizacion:**
```bash
npm run build && npm test && npm run lint
```

### 5. Scripts (MODIFICAR)
```json
{
  "scripts": {
    // AGREGAR (solo USUARIO ejecuta, NO el agente):
    "cdk:synth": "npx cdk synth",
    "cdk:diff": "npx cdk diff"
    // ELIMINAR scripts que usen 'serverless' directamente
  }
}
```

### 6. Engines (AGREGAR)
```json
{
  "engines": {
    "node": ">=XX",
    "npm": ">=XX"
  }
}
```
Ajustar segun la version de Node objetivo del proyecto.

---

## MODIFICACIONES tsconfig.json (ACTUALIZAR EXISTENTE)

**NUNCA crear `tsconfig.cdk.json`**

```json
{
  "compilerOptions": {
    "noUnusedParameters": false,
    "noUnusedLocals": false,
    "target": "ES2020",
    "module": "commonjs",
    "lib": ["ES2020"]
  },
  "include": [
    "./iac/**/*.ts",
    "./stacks/**/*.ts"
  ],
  "exclude": [
    "cdk.out"
  ]
}
```

---

## .eslintignore (AGREGAR)
```
iac
stacks
cdk.out
```

## .gitignore (AGREGAR)
```
cdk.out
```

---

## ANALISIS VULNERABILIDADES npm

**Objetivo:** CERO critical/high, solo warnings en devDependencies

```bash
npm audit && npm outdated
# Eliminar paquetes sin uso o abandonados
# Actualizar paquetes con vulnerabilidades
npm audit && npm test && npm run build
```

**Criterios exito:** 0 critical/high, 100% tests passing, build sin errores

---

## CHECKLIST PRE-AUDITORIA (`cdk diff`)

| # | Verificacion |
|---|--------------|
| 1 | Lambda Version Output con ExportName exacto |
| 2 | IAM Arrays respetados (no simplificar `["x"]` -> `"x"`) |
| 3 | LogGroup Override al CfnLogGroup correcto |
| 4 | EventInvokeConfig con `destinationConfig: {}` (si aplica) |
| 5 | Export Names exactos |
| 6 | API Gateway Permission con SourceArn correcto |
| 7 | JSON IAM Policy copiado literal |
| 8 | VPC config usa configuracion directa (si aplica) |

**Diferencias NO Aceptables (ERROR):**
- Recursos con estado recreandose
- IAM Role con statements cambiados
- Export Names diferentes
- Recursos eliminados sin reemplazo

---

## CHECKLIST FINAL

- [ ] Solo `main-stack.ts` extiende `cdk.Stack`
- [ ] `iac/app.ts` linea 1 = `import 'dotenv/config';`
- [ ] `aws-cdk` y `aws-cdk-lib` MISMA version
- [ ] Lambda Version Output con ExportName exacto
- [ ] Deployment Bucket Output (si existe en SLS)
- [ ] Tags verificados vs template SLS
- [ ] Dependencias Serverless evaluadas (eliminar/conservar con justificacion)
- [ ] VPC usa configuracion directa si aplica
- [ ] Lambda usa `fromAsset('<build_dir>')` (NO `'.'`)
- [ ] Variables de entorno coinciden EXACTAMENTE con serverless.yml
- [ ] Logical IDs preservados con overrideLogicalId en todos los recursos con estado

---

## REFERENCIA RAPIDA: L2 vs L1

**Usar L2 + Escape Hatches en 95% de casos**
- Deployment automatico, type-safe, menos codigo

**Usar L1 solo si:**
- Pipeline REQUIERE artifact S3 especifico
- IAM ultra-complejo que falla con override

**Regla de Oro:** Preferir L2 (lambda.Function + Code.fromAsset) sobre L1 a menos que razon tecnica especifica.
