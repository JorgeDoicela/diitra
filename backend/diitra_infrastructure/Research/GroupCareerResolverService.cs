using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using diitra_application.Common.Academic;
using diitra_application.Research;
using diitra_infrastructure.Common.Academic;
using diitra_infrastructure.data.models;
using Microsoft.EntityFrameworkCore;

namespace diitra_infrastructure.Research
{
    public class GroupCareerResolverService : IGroupCareerResolverService
    {
        private readonly DiitraContext _context;
        private readonly IAcademicPeriodService _academicPeriodService;
        private readonly ISigafiAcademicService _sigafiAcademicService;

        public GroupCareerResolverService(
            DiitraContext context,
            IAcademicPeriodService? academicPeriodService = null,
            ISigafiAcademicService? sigafiAcademicService = null)
        {
            _context = context;
            _academicPeriodService = academicPeriodService ?? new AcademicPeriodService(context);
            _sigafiAcademicService = sigafiAcademicService ?? new SigafiAcademicService(context, _academicPeriodService);
        }

        public async Task<HashSet<int>> ResolveCareerIdsForCedulasAsync(
            IEnumerable<string> cedulas,
            CancellationToken cancellationToken = default)
        {
            var result = new HashSet<int>();
            var normalizedCedulas = cedulas
                .Where(c => !string.IsNullOrWhiteSpace(c))
                .Select(c => c.Trim())
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToList();

            if (normalizedCedulas.Count == 0) return result;

            var currentPeriod = await _academicPeriodService.GetActivePeriodAsync(cancellationToken);
            if (currentPeriod == null) return result;

            var profCareers = await _sigafiAcademicService.GetTeacherCareersAsync(
                normalizedCedulas,
                currentPeriod.IdPeriodo,
                cancellationToken);
            foreach (var career in profCareers)
            {
                result.Add(career.IdCarrera);
            }

            var matriculasNiveles = await _context.Matriculas.AsNoTracking()
                .Where(m => normalizedCedulas.Contains(m.IdAlumno.Trim()) && m.IdPeriodo == currentPeriod.IdPeriodo && m.Valida == 1)
                .Select(m => m.IdNivel)
                .Distinct()
                .ToListAsync(cancellationToken);

            var directNiveles = await _context.Alumnos.AsNoTracking()
                .Where(a => normalizedCedulas.Contains(a.IdAlumno.Trim()) && a.IdNivel != null)
                .Select(a => a.IdNivel!.Value)
                .Distinct()
                .ToListAsync(cancellationToken);

            var allNiveles = matriculasNiveles.Concat(directNiveles).Distinct().ToList();
            if (allNiveles.Count > 0)
            {
                var studentCareerIds = await _context.Cursos.AsNoTracking()
                    .Where(c => allNiveles.Contains(c.IdNivel))
                    .Select(c => c.IdCarrera)
                    .Distinct()
                    .ToListAsync(cancellationToken);

                foreach (var idCarrera in studentCareerIds)
                {
                    result.Add(idCarrera);
                }
            }

            return result;
        }

        public async Task<Dictionary<string, string>> ResolveStudentCareerNamesByCedulaAsync(
            IEnumerable<string> cedulas,
            string periodId,
            CancellationToken cancellationToken = default)
        {
            var result = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
            var normalizedCedulas = cedulas
                .Where(c => !string.IsNullOrWhiteSpace(c))
                .Select(c => c.Trim())
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .ToList();

            if (normalizedCedulas.Count == 0 || string.IsNullOrWhiteSpace(periodId)) return result;

            var matriculas = await _context.Matriculas.AsNoTracking()
                .Where(m => normalizedCedulas.Contains(m.IdAlumno.Trim()) && m.IdPeriodo == periodId && m.Valida == 1)
                .Select(m => new { IdAlumno = m.IdAlumno.Trim(), m.IdNivel })
                .ToListAsync(cancellationToken);

            var directNiveles = await _context.Alumnos.AsNoTracking()
                .Where(a => normalizedCedulas.Contains(a.IdAlumno.Trim()) && a.IdNivel != null)
                .Select(a => new { IdAlumno = a.IdAlumno.Trim(), IdNivel = a.IdNivel!.Value })
                .ToListAsync(cancellationToken);

            var nivelByStudent = new Dictionary<string, int>(StringComparer.OrdinalIgnoreCase);
            foreach (var ced in normalizedCedulas)
            {
                var mat = matriculas.FirstOrDefault(m => m.IdAlumno.Equals(ced, StringComparison.OrdinalIgnoreCase));
                var dir = directNiveles.FirstOrDefault(a => a.IdAlumno.Equals(ced, StringComparison.OrdinalIgnoreCase));
                var idNivel = mat?.IdNivel ?? dir?.IdNivel;
                if (idNivel.HasValue)
                {
                    nivelByStudent[ced] = idNivel.Value;
                }
            }

            var neededNiveles = nivelByStudent.Values.Distinct().ToList();
            if (neededNiveles.Count == 0) return result;

            var cursos = await _context.Cursos.AsNoTracking()
                .Where(c => neededNiveles.Contains(c.IdNivel))
                .Select(c => new { c.IdNivel, c.IdCarrera })
                .ToListAsync(cancellationToken);

            var neededCarreraIds = cursos.Select(c => c.IdCarrera).Distinct().ToList();
            var carrerasDict = await _context.Carreras.AsNoTracking()
                .Where(c => neededCarreraIds.Contains(c.IdCarrera) && c.Carrera1 != null)
                .ToDictionaryAsync(c => c.IdCarrera, c => c.Carrera1!, cancellationToken);

            foreach (var kvp in nivelByStudent)
            {
                var names = cursos
                    .Where(c => c.IdNivel == kvp.Value && carrerasDict.ContainsKey(c.IdCarrera))
                    .Select(c => carrerasDict[c.IdCarrera])
                    .Distinct()
                    .ToList();

                if (names.Count > 0)
                {
                    result[kvp.Key] = string.Join(", ", names);
                }
            }

            return result;
        }
    }
}
