using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Diagnostics;
using diitra_domain.Common.MultiSystem;

namespace diitra_infrastructure.data.Interceptors;

/// <summary>
/// Interceptor stateless que garantiza el aislamiento estricto por id_sistema en escritura
/// para todas las entidades compartidas que implementan ISystemScopedEntity.
/// </summary>
public sealed class SystemScopeSaveChangesInterceptor : SaveChangesInterceptor
{
    private readonly Func<int> _sistemaIdProvider;

    public SystemScopeSaveChangesInterceptor(Func<int> sistemaIdProvider)
    {
        _sistemaIdProvider = sistemaIdProvider ?? throw new ArgumentNullException(nameof(sistemaIdProvider));
    }

    public override InterceptionResult<int> SavingChanges(
        DbContextEventData eventData,
        InterceptionResult<int> result)
    {
        EnforceSystemScope(eventData.Context);
        return base.SavingChanges(eventData, result);
    }

    public override ValueTask<InterceptionResult<int>> SavingChangesAsync(
        DbContextEventData eventData,
        InterceptionResult<int> result,
        CancellationToken cancellationToken = default)
    {
        EnforceSystemScope(eventData.Context);
        return base.SavingChangesAsync(eventData, result, cancellationToken);
    }

    private void EnforceSystemScope(DbContext? context)
    {
        if (context is null)
        {
            return;
        }

        var sistemaId = _sistemaIdProvider();

        foreach (var entry in context.ChangeTracker.Entries<ISystemScopedEntity>())
        {
            switch (entry.State)
            {
                case EntityState.Added:
                    if (entry.Entity.IdSistema == 0)
                    {
                        entry.Entity.IdSistema = sistemaId;
                    }
                    else if (entry.Entity.IdSistema != sistemaId)
                    {
                        throw new InvalidOperationException(
                            $"Aislamiento multi-sistema violado al insertar {entry.Entity.GetType().Name}: " +
                            $"se esperaba id_sistema={sistemaId}, se recibió {entry.Entity.IdSistema}.");
                    }
                    break;

                case EntityState.Modified:
                case EntityState.Deleted:
                    var originalSistemaId = entry.OriginalValues.GetValue<int>(nameof(ISystemScopedEntity.IdSistema));
                    if (originalSistemaId != sistemaId || entry.Entity.IdSistema != sistemaId)
                    {
                        throw new InvalidOperationException(
                            $"Aislamiento multi-sistema violado al ejecutar {entry.State} sobre {entry.Entity.GetType().Name}: " +
                            $"solo se permite operar sobre id_sistema={sistemaId}.");
                    }
                    break;
            }
        }
    }
}
