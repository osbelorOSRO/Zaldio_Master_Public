import path from 'node:path';
import { AREA_CODES } from '../shared/config.mjs';
import { fileExists, readText, rel, walkFiles } from '../shared/scan-files.mjs';
import { finding } from '../shared/report.mjs';

const AREA = AREA_CODES[11];

const REQUIRED_PROCESSOR_SPECS = [
  'src/actor/pipelines/changes.processor.ts',
  'src/actor/pipelines/messages.processor.ts',
  'src/actor/pipelines/msg-delegation.processor.ts',
  'src/actor/pipelines/thread-msg-delegation.processor.ts',
  'src/actor/transitions/actor-transitions.processor.ts',
  'src/meta-inbox/services/queue-sla.processor.ts',
];

const REQUIRED_REPOSITORY_SPECS = [
  'src/estadisticas/repositories/estadisticas.repository.ts',
  'src/settings/repositories/settings.repository.ts',
  'src/social-postings/repositories/social-postings.repository.ts',
  'src/accesos/repositories/tenant-auth-bootstrap.repository.ts',
  'src/accesos/reports/repositories/reports.repository.ts',
  'src/accesos/roles/repositories/roles.repository.ts',
  'src/accesos/users/repositories/users.repository.ts',
  'src/meta-inbox/repositories/contact.repository.ts',
  'src/meta-inbox/repositories/lead-catalog.repository.ts',
  'src/meta-inbox/repositories/lead-sales-analysis.repository.ts',
  'src/meta-inbox/repositories/leads-pipeline.repository.ts',
  'src/meta-inbox/repositories/offer-context.repository.ts',
  'src/meta-inbox/repositories/thread-assignment.repository.ts',
  'src/meta-inbox/repositories/thread-event.repository.ts',
  'src/meta-inbox/repositories/thread.repository.ts',
  'src/meta-inbox/repositories/whatsapp-identity.repository.ts',
  'src/offers/repositories/offers.repository.ts',
  'src/remunerations/repositories/remunerations.repository.ts',
  'src/sales-record/repositories/sales.repository.ts',
  'src/stage-control/repositories/stage-control.repository.ts',
  'src/stage-templates/repositories/stage-templates.repository.ts',
  'src/actor/pipelines/repositories/delegation-gate.repository.ts',
  'src/actor/pipelines/repositories/incoming-lead.repository.ts',
  'src/actor/pipelines/repositories/incoming-message-persistence.repository.ts',
  'src/master/repositories/master-auth-bootstrap.repository.ts',
  'src/master/repositories/master-roles.repository.ts',
  'src/master/repositories/master-tenants.repository.ts',
  'src/master/repositories/master-users.repository.ts',
];

const REQUIRED_SERVICE_SPECS = [
  'src/accesos/tenant-auth-bootstrap.service.ts',
  'src/auth/jti-denylist.service.ts',
  'src/health/health.service.ts',
  'src/master/master-access-auth.service.ts',
  'src/master/master-auth-bootstrap.service.ts',
  'src/master/master-auth.service.ts',
  'src/master/master-database.service.ts',
  'src/master/master-jti-denylist.service.ts',
  'src/master/master-sessions.service.ts',
  'src/master/master-tenant-provisioning.service.ts',
];

async function ensurePairedSpecs(findings, ctx, files, code, message, fix) {
  for (const relativeFile of files) {
    const absoluteFile = path.join(ctx.rootDir, relativeFile);
    const spec = absoluteFile.replace(/\.ts$/, '.spec.ts');
    if (await fileExists(spec)) continue;
    findings.push(
      finding({
        area: AREA,
        code,
        severity: 'warn',
        message,
        file: relativeFile,
        fix: `${fix} (${path.basename(spec)})`,
      }),
    );
  }
}

export async function check(ctx) {
  const findings = [];
  const controllers = (await walkFiles(ctx.srcDir, { extensions: ['.ts'] })).filter((f) =>
    f.endsWith('.controller.ts'),
  );
  const services = (await walkFiles(ctx.srcDir, { extensions: ['.ts'] })).filter((f) =>
    f.endsWith('.service.ts'),
  );
  let controllerMissing = 0;
  let serviceMissing = 0;
  for (const file of controllers) {
    const spec = file.replace(/\.ts$/, '.spec.ts');
    if (!(await fileExists(spec))) controllerMissing += 1;
  }
  for (const file of services) {
    const spec = file.replace(/\.ts$/, '.spec.ts');
    if (!(await fileExists(spec))) serviceMissing += 1;
  }
  if (controllerMissing > 0) {
    findings.push(
      finding({
        area: AREA,
        code: 'controller-spec-coverage-summary',
        severity: 'info',
        message: `${controllerMissing} controller(s) no tienen spec par directa.`,
        file: rel(ctx.rootDir, ctx.srcDir),
        fix: 'Agregar spec cuando cambie contrato/guard/envelope o registrar validacion manual.',
      }),
    );
  }
  if (serviceMissing > 0) {
    findings.push(
      finding({
        area: AREA,
        code: 'service-spec-coverage-summary',
        severity: 'info',
        message: `${serviceMissing} service(s) no tienen spec par directa.`,
        file: rel(ctx.rootDir, ctx.srcDir),
        fix: 'Agregar spec segun riesgo de dominio/refactor.',
      }),
    );
  }
  const processors = (await walkFiles(ctx.srcDir, { extensions: ['.ts'] })).filter((f) =>
    f.endsWith('.processor.ts'),
  );
  for (const processor of processors) {
    const spec = processor.replace(/\.ts$/, '.spec.ts');
    if (!(await fileExists(spec))) {
      findings.push(
        finding({
          area: AREA,
          code: 'processor-without-spec',
          severity: 'warn',
          message: 'Processor sin spec directa; jobs requieren contrato/payload.',
          file: rel(ctx.rootDir, processor),
          fix: `Agregar ${path.basename(spec)} o characterization de saga/job.`,
        }),
      );
    }
  }
  await ensurePairedSpecs(
    findings,
    ctx,
    REQUIRED_PROCESSOR_SPECS,
    'required-processor-spec-missing',
    'Processor clasificado con spec directa obligatoria sin spec par.',
    'Agregar spec directa segun matriz operativa de Area 11',
  );
  await ensurePairedSpecs(
    findings,
    ctx,
    REQUIRED_REPOSITORY_SPECS,
    'required-repository-spec-missing',
    'Repository clasificado con spec directa obligatoria sin spec par.',
    'Agregar repository spec o reclasificar el caso en ARCHITECTURE.md',
  );
  await ensurePairedSpecs(
    findings,
    ctx,
    REQUIRED_SERVICE_SPECS,
    'required-service-spec-missing',
    'Service clasificado con spec directa obligatoria sin spec par.',
    'Agregar service spec directa o reclasificar el caso en ARCHITECTURE.md',
  );
  const guards = (await walkFiles(ctx.srcDir, { extensions: ['.ts'] })).filter((f) =>
    f.endsWith('.guard.ts'),
  );
  for (const guard of guards) {
    const spec = guard.replace(/\.ts$/, '.spec.ts');
    if (await fileExists(spec)) continue;
    findings.push(
      finding({
        area: AREA,
        code: 'custom-guard-without-spec',
        severity: 'warn',
        message: 'Guard custom sin spec directa.',
        file: rel(ctx.rootDir, guard),
        fix: `Agregar ${path.basename(spec)} o documentar por que el guard queda cubierto indirectamente.`,
      }),
    );
  }
  for (const controller of controllers) {
    const spec = controller.replace(/\.ts$/, '.spec.ts');
    if (await fileExists(spec)) continue;
    const text = await readText(controller);
    const hasAuthSurface =
      /@UseGuards\s*\(|@ApiBearerAuth\s*\(|@RequirePermission\s*\(|@RequireRoles\s*\(/.test(
        text,
      );
    if (!hasAuthSurface) continue;
    findings.push(
      finding({
        area: AREA,
        code: 'guarded-controller-without-spec',
        severity: 'warn',
        message:
          'Controller con auth/guards/permisos explicitos sin spec directa.',
        file: rel(ctx.rootDir, controller),
        fix: `Agregar ${path.basename(spec)} o registrar validacion manual equivalente.`,
      }),
    );
  }
  return findings;
}
