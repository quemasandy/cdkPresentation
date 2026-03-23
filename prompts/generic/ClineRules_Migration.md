# Migracion Serverless Framework -> AWS CDK v2

# ACCIONES PROHIBIDAS - CONSUMO DE TOKENS (INVIOLABLE)

| Accion | Razon | Quien lo hace |
|--------|-------|---------------|
| `cdk synth` / `cdk diff` | Consume muchos tokens | **USUARIO** |
| Leer `.serverless/*.json` | Archivos enormes | **USUARIO** |
| Leer `cdk.out/*.json` | Archivos enormes | **USUARIO** |

**Protocolo obligatorio:**
1. El agente solicita al usuario ejecutar el comando
2. El usuario ejecuta y reporta resultados relevantes
3. El agente continua con la informacion proporcionada

---

# FUENTE UNICA DE VERDAD (INVIOLABLE)

**El archivo `serverless.yml` es la FUENTE UNICA DE VERDAD durante toda la migracion.**

- TODA decision de migracion se basa EXCLUSIVAMENTE en este archivo
- Si algo NO esta en `serverless.yml`, NO se inventa en CDK
- Si algo SI esta en `serverless.yml`, DEBE estar en CDK exactamente igual
- La migracion es 1:1, NO una "mejora" ni "optimizacion"
- NO preguntar "quieres que mejore X?" -- replicar exactamente
- Ante cualquier duda: **consultar `serverless.yml`**, no asumir

---

# MINIMAL FOLDER STRUCTURE (ESTRICTA)

## CERO CARPETAS NUEVAS EN RAIZ

**Si necesitas crear una carpeta para codigo CDK -> DEBE IR DENTRO DE `stacks/`**

| Quieres crear | PROHIBIDO | CORRECTO |
|---------------|-----------|----------|
| Configuracion | `config/` | `stacks/config/` |
| Constructs | `constructs/` | `stacks/{dominio}/` |
| Utilidades | `lib/`, `utils/` | `stacks/utils/` |
| Infraestructura | `infrastructure/` | `stacks/` |

**LISTA NEGRA - NUNCA CREAR EN RAIZ:**
- `constructs/`, `config/`, `lib/`, `utils/`, `infrastructure/`, `helpers/`
- Cualquier carpeta que no sea `iac/` o `stacks/`

**ARCHIVOS PROHIBIDOS - NUNCA CREAR:**
- `tsconfig.cdk.json` (actualizar `tsconfig.json` existente)
- `tsconfig.build.json`
- `tsconfig.*.json` (cualquier variante)

### tsconfig.json - ACTUALIZAR EXISTENTE (NO CREAR NUEVO)

**Cambios en `compilerOptions`:**
- `"noUnusedParameters": true` -> `false`
- `"noUnusedLocals": true` -> `false`
- `"target"` -> `"ES2020"`
- `"module"` -> `"commonjs"`
- **Agregar:** `"lib": ["ES2020"]`

**Cambios en `include`:**
- **Agregar:** `"./iac/**/*.ts"`, `"./stacks/**/*.ts"`

**Cambios en `exclude`:**
- **Agregar:** `"cdk.out"`

### package.json scripts - SOLO AGREGAR 2 SCRIPTS

```json
"cdk:synth": "npx cdk synth",
"cdk:diff": "npx cdk diff"
```

**PROHIBIDO:**
- Modificar scripts existentes (`build`, `test`, `start`, etc.) sin justificacion
- Agregar scripts de deploy CDK (`cdk:deploy`, `cdk:destroy`, etc.)

---

## NO HACER

- `cdk deploy` / `cdk destroy` / `cdk synth` / `cdk diff`
- Leer `.serverless/` o `cdk.out/`
- Agregar recursos no existentes en serverless.yml
- Cambiar valores (memory, timeout, retention)
- Crear multiples Stacks o NestedStacks
- Usar `cdk init`
- **Agregar variables de entorno que NO existen en serverless.yml**
- **Crear objetos VPC con `fromVpcAttributes()` o `fromLookup()` - genera warnings innecesarios**

---

## SI HACER

- Ante duda replicar el comportamiento de serverless framework 1:1
- Solicitar al usuario ejecutar validaciones
- Codigo en ingles, comunicacion en espanol
- Validar env vars con fail-fast
- `overrideLogicalId` en TODOS los recursos (excepto Lambda Version)
- `import 'dotenv/config'` linea 1 en `iac/app.ts`
- **IAM Arrays:** Si SLS usa array `["x"]`, mantener array. NO simplificar a string `"x"`
- **Usar CDK Fn.* helpers:** `Fn.ref()`, `Fn.sub()`, `Fn.getAtt()` en lugar de objetos raw
- **VPC Config:** Configuracion directa en `cfnFunction.vpcConfig` (NO usar `fromVpcAttributes()` ni `fromLookup()`)

---

## DECISION L1 vs L2 (Evaluar por proyecto)

**Esta decision se documenta en CHECKPOINT_FASE1.** No es regla fija.

### Preferir L2 (Function, Role) en la mayoria de casos:
- Code deployment automatico con `fromAsset()`
- Type-safe, menos verboso
- Escape hatches L1 disponibles para overrides

### L1 (CfnFunction, CfnRole) cuando:
- Se requiere `cdk diff` absolutamente limpio
- IAM policies usan `Fn::Sub` complejo
- Pipeline existente depende de artifact S3 especifico

### Diferencias clave:

| Aspecto | L1 (CfnXxx) | L2 |
|---------|-------------|-----|
| Handler | `'<build_dir>/index.handler'` (completo) | `'index.handler'` (relativo) |
| Timeout | `30` (numero) | `Duration.seconds(30)` |
| Function ref | `.ref` | `.functionName` |
| VPC | IDs directos | No usar VPC L2, usar cfnFunction.vpcConfig |
| LoggingConfig | No agregado | Remover con `addPropertyDeletionOverride` |

---

## CDK Fn.* Helpers (OBLIGATORIO)

```typescript
// NUNCA usar objetos raw con type casting
{ Ref: 'LogicalId' } as unknown as string

// SIEMPRE usar Fn helpers
Fn.ref('LogicalId')
Fn.sub('arn:aws:...')
Fn.getAtt('Id', 'Arn').toString()
```

---

## Diferencias BENIGNAS en Auditoria

Estas diferencias en `cdk diff` son **ACEPTABLES**:

| Diferencia | Razon |
|------------|-------|
| Lambda Version Logical ID | Hash impredecible (SLS aleatorio vs CDK deterministico) |
| Metadata `aws:cdk:path` | CDK lo agrega automaticamente |
| Orden de Tags | CDK ordena alfabeticamente |
| `AssumeRolePolicyDocument` formato | `Service: ["x"]` vs `Service: "x"` semanticamente identicos |
| Orden de elementos en arrays JSON | Si contienen mismos elementos |
| LogGroup `[~]` modificacion | Bueno: no es recreacion, solo actualizacion |

**Si ves warnings de VPC context (route tables), significa que estas usando `fromVpcAttributes()` incorrectamente. Usar configuracion directa en `cfnFunction.vpcConfig` elimina todos los warnings.**

---

## Arquitectura

### Single Stack
Un solo CloudFormation template, igual que SLS. Modularizar con Constructs **dentro de `stacks/`**, no con Stacks adicionales.

### cdk.json
```json
{
  "app": "npx ts-node --prefer-ts-exts iac/app.ts",
  "context": { "@aws-cdk/core:newStyleStackSynthesis": true }
}
```

---

## Patrones Clave

### 1. overrideLogicalId -- Preservar TODOS los Recursos Existentes
```typescript
const cfnLogGroup = logGroup.node.defaultChild as logs.CfnLogGroup;
cfnLogGroup.overrideLogicalId('FuncLogGroup'); // ID exacto del SLS

const cfnRole = role.node.defaultChild as iam.CfnRole;
cfnRole.overrideLogicalId('IamRoleLambdaExecution');

const cfnFunction = fn.node.defaultChild as lambda.CfnFunction;
cfnFunction.overrideLogicalId('FuncLambdaFunction');
```
**Como obtener IDs?** Del CHECKPOINT_FASE1.md (el usuario los proporciona)

### 2. Data-Driven -- Reducir Duplicacion
```typescript
const CONFIGS = [{ name: 'gateway_a' }, { name: 'gateway_b' }];
CONFIGS.forEach(cfg => new MyConstruct(this, cfg.name, cfg));
```

### 3. Fail-Fast -- Validar Variables de Entorno
```typescript
if (!process.env.REQUIRED_VAR) {
  throw new Error('REQUIRED_VAR is required');
}
```

### 4. IAM Inline Policies -- NO usar addToPolicy()
```typescript
const cfnRole = role.node.defaultChild as iam.CfnRole;
cfnRole.policies = [{
  policyName: 'service-policy', // Nombre exacto del SLS
  policyDocument: {
    Version: '2012-10-17',
    Statement: [/* COPIAR EXACTO DEL TEMPLATE SLS */]
  }
}];
```

### 5. Tags -- Replicar Exactamente
```typescript
cdk.Tags.of(app).add('TagKey', 'TagValue'); // Valores del template SLS
```

### 6. Lambda Permission con SourceArn Especifico
```typescript
const permission = new lambda.CfnPermission(this, 'LambdaPermission', {
  action: 'lambda:InvokeFunction',
  functionName: fn.functionArn,
  principal: 'apigateway.amazonaws.com',
  sourceArn: `arn:aws:execute-api:${region}:${account}:${restApiId}/*`
});
```

### 7. X-Ray Tracing Mode
```typescript
// PROHIBIDO: tracing: lambda.Tracing.PASS_THROUGH (crea Policy separada)
// CORRECTO: L1 escape hatch (no crea recursos IAM adicionales)
const cfnFunction = fn.node.defaultChild as lambda.CfnFunction;
cfnFunction.tracingConfig = { mode: 'PassThrough' }; // Valor del SLS
```

---

## Errores de Paridad Silenciosos

| Error CDK | Impacto | Solucion |
|-----------|---------|----------|
| LogGroup sin `overrideLogicalId` | **RECREACION** logs | Usar ID del CHECKPOINT |
| `addToPolicy()` | Crea Policy separada | Usar inline policies |
| `tracing` property L2 | Crea Policy separada | Usar L1 escape hatch |
| Lambda con `logGroup` L2 | Agrega LoggingConfig | Usar `addPropertyDeletionOverride` |
| Lambda sin DependsOn | Template diferente | Agregar `addDependency` |
| VTL sin trailing `\n` | JSON diferente | Agregar linea vacia final |
| EventInvokeConfig sin destConfig | Falta propiedad | Agregar `destinationConfig: {}` |
| Lambda Permission wildcard | Seguridad | Usar REST API ID especifico |
| IAM array simplificado a string | Ruido visual | Respetar formato original |

---

## CHECKLIST PRE-AUDITORIA

| # | Verificacion |
|---|--------------|
| 1 | Decision L1/L2 documentada en CHECKPOINT_FASE1? |
| 2 | Lambda Version Output con ExportName exacto? |
| 3 | IAM Arrays respetados? |
| 4 | LogGroup Override al CfnLogGroup correcto? |
| 5 | EventInvokeConfig con `destinationConfig: {}`? (si aplica) |
| 6 | Usando Fn.ref/Fn.sub/Fn.getAtt en lugar de objetos raw? |
| 7 | LoggingConfig removido si SLS no lo tiene? |
| 8 | Variables de entorno coinciden exactamente con serverless.yml? |
| 9 | VPC config usa configuracion directa? (si aplica) |

---

## Excepciones Permitidas
- Runtime: usar la version objetivo de Node.js del proyecto
- APIs deprecated: usar patrones modernos de CDK (ej: `logGroup` en vez de `logRetention`)

---

## Validacion (EJECUTA EL USUARIO)

El agente NO ejecuta validaciones. El usuario debe:

1. Ejecutar `npm run build`
2. Ejecutar `npm run cdk:synth`
3. Ejecutar `npm run cdk:diff`
4. Reportar resultados al agente si hay errores

El agente corrige el codigo basandose en los errores reportados por el usuario.

---

## Analisis y Correccion de Vulnerabilidades npm

### Objetivo
Reducir vulnerabilidades hasta que **solo queden warnings** (low/moderate en devDependencies).
**CERO vulnerabilidades critical o high.**

### Proceso

1. **Diagnostico:** `npm audit` + `npm outdated`
2. **Clasificar:**
   - Con actualizaciones disponibles -> Actualizar
   - Sin solucion (EOL, abandonados) -> Eliminar
   - Vuln solo en devDependencies -> Aceptable si low/moderate
   - Vuln en dependencies de produccion -> OBLIGATORIO corregir
3. **Orden de actualizacion:** TypeScript -> Test framework -> Linting -> Seguridad -> Build tools
4. **Validacion:** `npm audit && npm test && npm run build`

| Metrica | Requerido |
|---------|-----------|
| Vulnerabilidades critical | 0 |
| Vulnerabilidades high | 0 |
| Tests | 100% pasando |
| Build | Sin errores |
