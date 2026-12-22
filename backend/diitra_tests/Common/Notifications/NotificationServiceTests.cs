using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using diitra_application.Common.Notifications;
using diitra_domain.Identity.Entities;
using diitra_domain.Identity.Enums;
using diitra_infrastructure.Common.Notifications;
using diitra_infrastructure.data.models;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Moq;
using Xunit;

namespace diitra_tests.Common.Notifications;

[Trait("Category", "Unit")]
public sealed class NotificationServiceTests
{
    private static readonly string[] AdminRoleList = { RbacRoles.Admin };

    private static DiitraContext CreateContext(string dbName)
    {
        var options = new DbContextOptionsBuilder<DiitraContext>()
            .UseInMemoryDatabase(dbName)
            .Options;
        return new DiitraContext(options);
    }

    private static NotificationService CreateService(DiitraContext ctx, string? superAdminCedula = null)
    {
        var services = new ServiceCollection();
        var sp = services.BuildServiceProvider();
        var scopeFactory = sp.GetRequiredService<IServiceScopeFactory>();

        var config = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["Security:SuperAdminCedula"] = superAdminCedula ?? ""
            })
            .Build();

        return new NotificationService(
            ctx,
            Array.Empty<INotificationDriver>(),
            NullLogger<NotificationService>.Instance,
            scopeFactory,
            config);
    }

    [Fact]
    public async Task NotifyUser_Broadcast_And_NotifyByRoleCodes_PersistNotifications()
    {
        await using var ctx = CreateContext(nameof(NotifyUser_Broadcast_And_NotifyByRoleCodes_PersistNotifications));

        var adminRole = new Role { IdRol = 1, CodigoRol = RbacRoles.Admin, Nombre = "Administrador", EsActivo = true };
        var u1 = new User { IdUsuario = 1, IdSigafi = "1700000001", Nombre = "Docente Uno", TablaSigafi = "profesor", Activo = true, EmailInstitucional = "uno@istpet.edu.ec" };
        var u2 = new User { IdUsuario = 2, IdSigafi = "1700000002", Nombre = "Alumno Uno", TablaSigafi = "alumno", Activo = true };
        var u3 = new User { IdUsuario = 3, IdSigafi = "1700000099", Nombre = "Super Admin", TablaSigafi = "otros", Activo = true };

        ctx.Roles.Add(adminRole);
        ctx.Users.AddRange(u1, u2, u3);
        ctx.UserRoles.Add(new UserRole { IdUsuario = 1, IdRol = 1, EsActivo = true });
        ctx.Alumnos.Add(new Alumno { IdAlumno = "1700000002", PrimerNombre = "Alumno", ApellidoPaterno = "Uno", Email = "alumno@istpet.edu.ec" });
        await ctx.SaveChangesAsync();

        var svc = CreateService(ctx, superAdminCedula: "1700000099");

        await svc.NotifyUserAsync(1, "Aviso 1", "Detalle 1", "SISTEMA", "/dashboard");
        Assert.Equal(1, await ctx.InvNotificaciones.CountAsync(n => n.Destinatario == 1));

        await svc.BroadcastAsync("Difusión Docentes", "Mensaje", "DOCENTE", "/convocatorias");
        await svc.BroadcastAsync("Difusión General", "Mensaje todos", "ROL_DESCONOCIDO", "/home");
        Assert.True(await ctx.InvNotificaciones.CountAsync() >= 5);

        await svc.NotifyByRoleCodesAsync("Alerta Admin", "Revisar", AdminRoleList, "/admin",
            new Dictionary<string, string> { ["Categoria"] = "ADMIN" }, excludeUserId: 1);
        Assert.True(await ctx.InvNotificaciones.AnyAsync(n => n.Destinatario == 3 && n.Titulo == "Alerta Admin"));
    }

    [Fact]
    public async Task Welcome_Read_MarkAll_Delete_And_ClearRead_WorkCorrectly()
    {
        await using var ctx = CreateContext(nameof(Welcome_Read_MarkAll_Delete_And_ClearRead_WorkCorrectly));
        ctx.Users.Add(new User { IdUsuario = 10, IdSigafi = "1700000010", Nombre = "maria ejemplo", TablaSigafi = "profesor", Activo = true });
        await ctx.SaveChangesAsync();

        var svc = CreateService(ctx);

        // Primera vez envía bienvenida
        var w1 = await svc.TriggerWelcomeNotificationAsync(10);
        Assert.True(w1.Sent);
        Assert.Contains("Maria", w1.Titulo);

        // Segunda vez no repite
        var w2 = await svc.TriggerWelcomeNotificationAsync(10);
        Assert.False(w2.Sent);

        await svc.NotifyUserAsync(10, "Segunda", "Cuerpo", "PROYECTO", "/p/1");
        var list = (await svc.GetMyNotificationsAsync(10)).ToList();
        Assert.Equal(2, list.Count);

        var firstNotif = await ctx.InvNotificaciones.FirstAsync(n => n.Destinatario == 10 && n.Titulo == "Segunda");
        Assert.False(await svc.MarkAsReadAsync("not-a-guid"));
        Assert.True(await svc.MarkAsReadAsync(firstNotif.Uuid.ToString()));

        await svc.MarkAllAsReadAsync(10);
        Assert.All(await ctx.InvNotificaciones.Where(n => n.Destinatario == 10).ToListAsync(), n => Assert.True(n.Leido));

        var welcomeNotif = await ctx.InvNotificaciones.FirstAsync(n => n.Destinatario == 10 && n.Titulo.StartsWith("¡Bienvenido"));
        Assert.True(await svc.DeleteNotificationAsync(welcomeNotif.Uuid.ToString()));
        Assert.False(await svc.DeleteNotificationAsync("invalid"));

        await svc.ClearReadNotificationsAsync(10);
        Assert.Equal(0, await ctx.InvNotificaciones.CountAsync(n => n.Destinatario == 10));
    }

    [Fact]
    public async Task SubscribeAndUnsubscribe_CleansOldTokensAndReassignsExisting()
    {
        await using var ctx = CreateContext(nameof(SubscribeAndUnsubscribe_CleansOldTokensAndReassignsExisting));
        ctx.InvDispositivosTokens.Add(new InvDispositivoToken
        {
            IdUsuario = 1,
            DeviceToken = "old-token",
            Plataforma = "WEB",
            UltimaSincronizacion = DateTime.UtcNow.AddDays(-45)
        });
        await ctx.SaveChangesAsync();

        var svc = CreateService(ctx);

        await svc.SubscribeUserAsync(5, "active-token-1", "WEB");
        Assert.False(await ctx.InvDispositivosTokens.AnyAsync(t => t.DeviceToken == "old-token"));
        Assert.True(await ctx.InvDispositivosTokens.AnyAsync(t => t.DeviceToken == "active-token-1" && t.IdUsuario == 5));

        // Reasignar mismo dispositivo a otro usuario
        await svc.SubscribeUserAsync(6, "active-token-1", "ANDROID");
        var reassigned = await ctx.InvDispositivosTokens.SingleAsync(t => t.DeviceToken == "active-token-1");
        Assert.Equal(6, reassigned.IdUsuario);
        Assert.Equal("ANDROID", reassigned.Plataforma);

        await svc.UnsubscribeUserAsync(6, "active-token-1");
        Assert.Empty(await ctx.InvDispositivosTokens.ToListAsync());
    }
}
