ultrathink
@serverless.yml
@package.json

Actua como Arquitecto AWS Senior. Migracion: **Serverless Framework -> AWS CDK (TypeScript)**

---

# FASE 1: ANALISIS RAPIDO

## PASO 0: PRE-ESCANEO (EJECUTAR PRIMERO)

Antes de procesar todo el documento, escanea `serverless.yml` y marca SI/NO:

| Detector | Buscar | Presente? |
|----------|--------|------------|
| **Runtime** | `runtime:` -> version actual de Node.js | Version: _____ |
| **Handler path** | `handler:` -> usa `dist/`, `build/`, `src/`, u otro? | Path: _____ |
| **Tracing** | `tracing:` o plugin `serverless-plugin-tracing` | [ ] |
| **VTL** | `RequestTemplates:` o `ResponseTemplates:` | [ ] |
| **EventInvokeConfig** | `maximumRetryAttempts` en functions | [ ] |
| **Secrets Manager** | `secretsmanager:` en iamRoleStatements | [ ] |
| **Cognito** | `AuthorizationType: COGNITO_USER_POOLS` | [ ] |
| **ARNs dinamicos** | `${env:`, `${self:`, `Fn::Sub` en IAM | [ ] |
| **Recursos repetitivos** | >3 EventBridge rules, SNS, o similares | [ ] |
| **VPC Config** | `vpc:` con `securityGroupIds` y `subnetIds` | [ ] |
| **Code packaging** | `package.artifact` o S3 deployment bucket | [ ] |
| **Multiples Lambdas** | >1 funcion definida en functions | [ ] |

**Solo profundiza en secciones marcadas SI.**

---

## DECISION CRITICA: L1 (Cfn) o L2 Constructs?

**Analizar ANTES de escribir codigo.** Esta decision impacta toda la migracion.

### Preferir L2 (lambda.Function, iam.Role) - RECOMENDACION BASADA EN EXPERIENCIA REAL

| Ventaja L2 | Impacto |
|-----------|---------|
| **Code deployment automatico** | `Code.fromAsset('<build_dir>')` - CDK empaqueta y sube automaticamente |
| **Workflow simplificado** | `npm run build && cdk deploy` (no requiere subir a S3 manualmente) |
| **Handler limpio** | `'index.handler'` vs `'<build_dir>/index.handler'` |
| **Type-safe** | Mejor soporte de IDE, enums (Runtime.NODEJS_XX_X) |
| **Menos verboso** | Timeout usa Duration, Role acepta IRole directamente |
| **VPC sin lookups** | Usar `cfnFunction.vpcConfig` directo - sin API calls en synth |
| **Logical IDs preservables** | `overrideLogicalId()` funciona igual en L2 |

### Cuando CONSIDERAR L1 (casos excepcionales)

| Indicador | Razon |
|-----------|-------|
| Deployment bucket S3 ya configurado | Si el pipeline actual depende de artifact S3 especifico |
| IAM policies ultra-complejas con Fn::Sub | L1 permite copiar JSON literal sin conversion |
| Recursos legacy con dependencias fragiles | Si cambiar logical IDs es riesgoso |

### ESTRATEGIA GANADORA (Hibrida)

**Usar L2 como base + escape hatches L1 cuando sea necesario:**

```typescript
const fn = new lambda.Function(this, 'Fn', {
  runtime: lambda.Runtime.NODEJS_XX_X, // Version objetivo del proyecto
  handler: 'index.handler',
  code: lambda.Code.fromAsset('<build_dir>'), // Detectar del serverless.yml
  role: lambdaRole,
});

const cfnFn = fn.node.defaultChild as lambda.CfnFunction;
cfnFn.overrideLogicalId('FuncLambdaFunction'); // ID exacto del SLS template
cfnFn.tracingConfig = { mode: 'PassThrough' }; // Valor del SLS template
cfnFn.addPropertyDeletionOverride('LoggingConfig'); // Si SLS no lo tiene
```

---

## REGLAS CORE (MEMORIZAR)

```
1. serverless.yml = FUENTE UNICA DE VERDAD (migracion 1:1, no "mejoras")
2. CERO: cambios logica | recursos nuevos | eliminaciones | deploys auto | modificar src/
3. UN SOLO Stack + modularizar con Constructs (NO multiples Stacks)
4. overrideLogicalId() en TODO recurso con estado EXCEPTO Lambda Version (hash impredecible)
5. Recursos existentes: fromXxxArn() / fromXxxName() (NUNCA crear nuevos)
6. IAM: COPIAR JSON LITERAL del template SLS (NO reconstruir statements)
7. Lambda Version: Aceptar diferencia en Logical ID, PRESERVAR Export Name
8. IAM Arrays: Si SLS usa array ["x"], mantener array. NO simplificar a string "x"
```

---

## ESTRUCTURA OBLIGATORIA

```
iac/app.ts              -> import 'dotenv/config' en linea 1, instancia UN Stack
stacks/main-stack.ts    -> UNICO que extiende cdk.Stack
stacks/{dominio}/       -> Constructs modulares
stacks/config/          -> Configuracion de ambiente
```

**PROHIBIDO:** `constructs/`, `lib/`, `tsconfig.cdk.json`, multiples Stacks

---

## ANALISIS PRINCIPAL

### 1. Identidad y Configuracion

Extraer de serverless.yml:
- Servicio, Funciones, Handlers, Runtime
- Memory, Timeout, Reserved Concurrency
- Triggers (API GW, EventBridge, SQS, SNS, Schedule, etc.)
- Variables de ambiente
- Plugins -> mapear a equivalentes CDK
- Build output directory (dist/, build/, src/, etc.)

### 2. Recursos Externos (NO crear, REFERENCIAR)

Identificar patrones como `${self:service}-*-${env:VAR}` que indican recursos existentes.

```typescript
// CORRECTO: referenciar
const table = dynamodb.Table.fromTableName(this, 'Table', tableName);
const queue = sqs.Queue.fromQueueArn(this, 'Queue', queueArn);

// PROHIBIDO: crear
// const table = new dynamodb.Table(this, 'Table', {...});
```

### 2.1 VPC Config (Si Aplica)

**UNICA ESTRATEGIA VALIDA: Configuracion Directa en cfnFunction.vpcConfig**

En migraciones reales, usar `ec2.Vpc.fromVpcAttributes()` genera warnings de VPC context que SLS nunca tuvo. SLS solo usa `securityGroupIds` y `subnetIds` directamente en CloudFormation.

```typescript
// NO incluir vpc/vpcSubnets/securityGroups en el constructor L2
const fn = new lambda.Function(this, 'Function', { /* ... */ });

const cfnFunction = fn.node.defaultChild as lambda.CfnFunction;
cfnFunction.vpcConfig = {
  securityGroupIds: config.securityGroupIds,
  subnetIds: config.subnetIds,
};
```

### 3. Identificacion de Ambientes

Detectar del serverless.yml:
- Que ambientes existen (dev, staging, prod, etc.)
- Como se selecciona el ambiente (variable de entorno, parametro, stage)
- Que variables cambian entre ambientes

### 4. Dependencias a EVALUAR

En package.json buscar y clasificar:

| Categoria | Accion |
|-----------|--------|
| `serverless` y `serverless-*` plugins | Evaluar cuales eliminar y cuales conservar (algunos pueden seguir siendo necesarios) |
| Dependencias sin uso en ningun script | Candidatas a eliminar (verificar con grep) |
| Scripts que usan `serverless` | Reemplazar con equivalentes CDK |

**Comando para verificar uso de una dependencia:**
```bash
grep -r "nombre-paquete" package.json src/
```

### 5. VULNERABILIDADES a Analizar

Ejecutar ANTES de migrar:
```bash
npm audit
npm outdated
```

Documentar en CHECKPOINT_FASE1:
- Version actual de cada paquete con vulnerabilidades
- Version segura objetivo
- Severidad (critical, high, moderate, low)

---

## EXTRACCION DE LOGICAL IDs (EJECUTA EL USUARIO)

El agente NO puede ejecutar comandos CDK ni leer archivos de `.serverless/` ya que consumen demasiados tokens.

### El USUARIO debe ejecutar y proporcionar los resultados:

1. Generar template: `npx serverless@3 package` (o la version de SLS del proyecto)
2. Extraer Logical IDs criticos (Lambda, Role, LogGroup, Permission, Version)
3. Extraer Outputs/Exports
4. Extraer TracingConfig
5. Extraer Tags

**El agente debe solicitar esta informacion al usuario cuando la necesite.**

---

## SECCIONES CONDICIONALES (solo si detectaste SI arriba)

### Si VTL = SI
Copiar `RequestTemplates`/`ResponseTemplates` EXACTAMENTE como string literal. NO refactorizar VTL.

### Si EventInvokeConfig = SI
CDK no expone en `lambda.Function`. Crear `CfnEventInvokeConfig` con `addDependency()`.

### Si Tracing = SI
Extraer TracingConfig del template SLS. Replicar: `PassThrough`, `Active`, o `Disabled`.

### Si Cognito = SI
Usar constructs L1 (`CfnMethod`, `CfnAuthorizer`) para control total. NUNCA `LambdaRestApi`.

### Si ARNs dinamicos = SI
Verificar CADA ARN contra template SLS. ARN mal construido = Lambda sin permisos en runtime.

### Si Secrets Manager = SI
Considerar wildcard (Secrets Manager agrega sufijos random al nombre del secreto).

### Si EventBridge API Destinations = SI
Usar constructs L1 (`CfnConnection`, `CfnApiDestination`) con `overrideLogicalId`. Resultado: diff muy limpio.

---

## CDK vs Serverless (Diferencias Clave)

| Serverless | CDK | Accion |
|------------|-----|--------|
| Build auto | Manual | `npm run build` ANTES de cualquier comando CDK |
| .env auto | Manual | `import 'dotenv/config'` linea 1 |
| Validacion auto | Manual | Usuario ejecuta validacion |

---

## PUNTOS DE ATENCION CRITICOS (ANALIZAR ANTES DE CODIFICAR)

### 0. X-Ray/Tracing
- **Detectar:** serverless.yml tiene `tracing:` o usa plugin?
- **Riesgo:** CDK defaults difieren de SLS. Causa muchos errores en auditorias.
- **Accion:** Extraer TracingConfig del template SLS y replicar 1:1.

### 1. VTL Templates (Si aplica)
- **Detectar:** Hay `RequestTemplates` o `ResponseTemplates` con VTL?
- **Riesgo:** VTL no tiene validacion compile-time.
- **Accion:** Copiar EXACTAMENTE como string literal. NO refactorizar.

### 2. Recursos Repetitivos (EventBridge, SNS, etc.)
- **Detectar:** Hay multiples recursos casi identicos (>3)?
- **Evaluar:** Un patron data-driven (loop) reduce duplicacion sin perder paridad?
- **Cuidado:** El patron debe generar los MISMOS Logical IDs que SLS.

### 3. ARNs Dinamicos en IAM
- **Detectar:** IAM policies tienen ARNs con interpolacion?
- **Riesgo:** ARNs mal construidos = Lambda sin permisos en runtime.
- **Accion:** Verificar CADA ARN contra el template SLS generado.

### 4. OverrideLogicalId (SIEMPRE CRITICO)
- **Regla:** TODO recurso con estado DEBE preservar su Logical ID de SLS.
- **Verificar:** Lambda, Role, LogGroup, Permission, EventInvokeConfig, API Resources.
- **Consecuencia de error:** CloudFormation recrea el recurso -> perdida de datos/downtime.

### 5. EventInvokeConfig (Si aplica)
- **Detectar:** serverless.yml tiene `maximumRetryAttempts`?
- **Riesgo:** CDK no lo expone en `lambda.Function`, necesita recurso separado.
- **Accion:** Crear `CfnEventInvokeConfig` con `addDependency()` explicito.

### 6. Secrets Manager ARNs (Si aplica)
- **Detectar:** IAM policies referencian secretos con sufijos variables?
- **Riesgo:** Secrets Manager agrega sufijos random al nombre del secreto.
- **Considerar:** Wildcard pattern si es necesario.

### 7. EventBridge API Destinations
- **Detectar:** Hay multiples `CfnConnection` o `CfnApiDestination`?
- **Estrategia:** Usar L1 (`CfnConnection`, `CfnApiDestination`) con `overrideLogicalId`.

---

## CHECKPOINT_FASE1.md - TEMPLATE

```markdown
# CHECKPOINT FASE 1 - [NOMBRE_SERVICIO]

## 1. IDENTIDAD
- Servicio:
- Funciones Lambda: (listar todas)
- Handlers:
- Runtime actual:
- Runtime objetivo:
- Build output directory:

## 2. CONFIGURACION (por cada Lambda)
| Funcion | Memory | Timeout | Reserved Concurrency |
|---------|--------|---------|----------------------|
| | MB | seg | |

## 3. DECISIONES DE ARQUITECTURA

### Estrategia de Constructs
| Decision | Seleccion | Justificacion |
|----------|-----------|---------------|
| **L1 vs L2** | L2 (RECOMENDADO) / L1 | Razon: |
| **VPC Config** | Configuracion Directa / fromVpcAttributes | Razon: |
| **IAM Policy** | JSON literal / IRole con override | Razon: |
| **Code Asset** | fromAsset('<dir>') / S3 bucket/key | Razon: |

## 4. LOGICAL IDs CRITICOS (del template SLS)
| Recurso | Logical ID SLS | overrideLogicalId? |
|---------|----------------|---------------------|
| Lambda | | SI |
| IAM Role | | SI |
| LogGroup | | SI |
| Permission | | SI |
| Lambda Version | | NO (hash impredecible) |
| (otros recursos) | | |

## 5. OUTPUTS A PRESERVAR (CRITICO)
| Output | Export Name | Nota |
|--------|-------------|------|
| (detectar del template SLS) | (Export Name EXACTO) | |

## 6. TAGS EXACTOS
| Key | Value |
|-----|-------|
| (extraer del template SLS) | |

## 7. TRACING CONFIG
- Modo: PassThrough / Active / Disabled

## 8. VARIABLES DE ENTORNO (SOLO las de serverless.yml)

**CRITICO:** Solo incluir variables que EXISTEN en `serverless.yml`. NO agregar variables nuevas.

| Variable | Origen en SLS | Requerida en CDK |
|----------|---------------|------------------|
| | | |

## 9. AMBIENTES DEL PROYECTO
| Ambiente | Variable/Stage |
|----------|----------------|
| (detectar del serverless.yml) | |

## 10. DEPENDENCIAS A EVALUAR

### Plugins Serverless:
| Plugin | Se usa activamente? | Equivalente CDK | Accion |
|--------|---------------------|-----------------|--------|
| | | | Eliminar / Conservar / Migrar |

### Dependencias con Vulnerabilidades:
| Paquete | Version Actual | Version Segura | Severidad |
|---------|----------------|----------------|-----------|
| | | | |

### Scripts Obsoletos:
| Script | Usa Serverless? | Accion |
|--------|-----------------|--------|
| | | Eliminar / Reemplazar |

## 11. PUNTOS DE ATENCION DETECTADOS
| Punto | Detectado | Ubicacion | Accion |
|-------|-----------|-----------|--------|
| X-Ray | Si/No | | Usar L1 escape hatch |
| VTL | Si/No | | Copiar literal |
| EventInvokeConfig | Si/No | | CfnEventInvokeConfig |
| IAM con Fn::Sub | Si/No | | Copiar JSON literal exacto |
| IAM Arrays vs Strings | Si/No | | Respetar formato original |
| API GW SourceArn | Si/No | | Usar CfnPermission manual |
| EventBridge API Dest | Si/No | | Usar L1 + overrideLogicalId |
| VPC Config | Si/No | | cfnFunction.vpcConfig directo |
| Multiples Lambdas | Si/No | | Evaluar patrones data-driven |

## 12. DIFERENCIAS ACEPTABLES EN AUDITORIA
| Diferencia | Aceptable | Razon |
|------------|-----------|-------|
| Lambda Version Logical ID | SI | Hash impredecible - preservar Export Name |
| Metadata `aws:cdk:path` | SI | CDK lo agrega automaticamente |
| Orden de Tags | SI | CDK ordena alfabeticamente |
| SourceArn Fn::Sub vs Fn::Join | SI | Si apunta al mismo recurso |
| AssumeRolePolicyDocument formato | SI | `Service: ["x"]` vs `Service: "x"` semanticamente identicos |
| Orden de elementos en arrays JSON | SI | Si contienen los mismos elementos |
| LogGroup `[~]` modificacion | SI | No es recreacion, solo actualizacion |

## 13. DEPENDENCIAS CDK A AGREGAR
- aws-cdk-lib: ^2.x.x (ultima estable)
- aws-cdk: ^2.x.x (MISMA version que aws-cdk-lib)
- constructs: ^10.x.x
- dotenv: (si no existe ya)
```

---
