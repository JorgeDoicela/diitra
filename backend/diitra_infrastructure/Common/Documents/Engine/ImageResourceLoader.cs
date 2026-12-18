using iText.IO.Image;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;

namespace Diitra.Infrastructure.Common.Documents.Engine
{
    /// <summary>
    /// Cargador de recursos de imagen desde el sistema de archivos.
    ///
    /// Las imágenes institucionales (portadas, fondos, logos) se almacenan como
    /// archivos físicos .jpg en Resources/Images/, en lugar de strings Base64
    /// embebidos en código C#.
    ///
    /// FLUJO DE DESARROLLO:
    ///   - En modo Development → busca directamente en el código fuente.
    ///   - En modo Production  → busca en el directorio de publicación (copiado por .csproj).
    ///
    /// AGREGAR UNA NUEVA IMAGEN:
    ///   1. Colocar el archivo .jpg en Resources/Images/nombre_imagen.jpg
    ///   2. Agregar <None Update="..."> en el .csproj o extender el glob existente
    ///   3. Llamar LoadAsBase64Async("nombre_imagen") o LoadAsImageDataAsync("nombre_imagen")
    /// </summary>
    public class ImageResourceLoader
    {
        private readonly string _sourceRoot;
        private readonly bool _isDevelopment;
        private readonly ILogger<ImageResourceLoader>? _logger;

        private const string ImagesRelativePath = "Common/Documents/Resources/Images";

        public ImageResourceLoader(IHostEnvironment environment, ILogger<ImageResourceLoader>? logger = null)
        {
            _isDevelopment = environment.IsDevelopment();
            _logger = logger;

            _sourceRoot = _isDevelopment
                ? FindSourceRoot()
                : Path.Combine(AppContext.BaseDirectory, ImagesRelativePath);
        }

        /// <summary>
        /// Carga una imagen como bytes crudos con su Content-Type para servirla vía HTTP
        /// o incrustarla como data URI. Devuelve null si el archivo no existe.
        /// </summary>
        public async Task<(byte[] Bytes, string ContentType, string FileName)?> LoadRawAsync(string imageName)
        {
            var filePath = GetImagePath(imageName);

            if (!File.Exists(filePath))
            {
                _logger?.LogWarning("ImageResourceLoader: Imagen '{Name}' no encontrada en '{Path}'.", imageName, filePath);
                return null;
            }

            var bytes = await File.ReadAllBytesAsync(filePath);
            var fileName = Path.GetFileName(filePath);
            return (bytes, GetContentType(fileName), fileName);
        }

        /// <summary>
        /// Carga una imagen como string Base64 (para inyectar en HTML/CSS vía Handlebars).
        /// Devuelve null si el archivo no existe.
        /// </summary>
        public async Task<string?> LoadAsBase64Async(string imageName)
        {
            var raw = await LoadRawAsync(imageName);
            return raw == null ? null : Convert.ToBase64String(raw.Value.Bytes);
        }

        /// <summary>
        /// Carga una imagen como iText ImageData (para usar directamente en el renderizador PDF).
        /// Devuelve null si el archivo no existe.
        /// </summary>
        public async Task<ImageData?> LoadAsImageDataAsync(string imageName)
        {
            var raw = await LoadRawAsync(imageName);
            return raw == null ? null : ImageDataFactory.Create(raw.Value.Bytes);
        }

        public static string GetContentType(string fileName)
        {
            var ext = Path.GetExtension(fileName).ToLowerInvariant();
            return ext switch
            {
                ".png" => "image/png",
                ".webp" => "image/webp",
                ".jpg" or ".jpeg" => "image/jpeg",
                _ => "application/octet-stream"
            };
        }

        private string GetImagePath(string imageName)
        {
            var sanitizedName = Path.GetFileName(imageName.Trim());
            if (string.IsNullOrEmpty(sanitizedName))
            {
                return Path.Combine(_sourceRoot, "__invalid__");
            }

            // Si ya tiene extensión soportada, usarla directamente
            if (sanitizedName.EndsWith(".jpg", StringComparison.OrdinalIgnoreCase) ||
                sanitizedName.EndsWith(".jpeg", StringComparison.OrdinalIgnoreCase) ||
                sanitizedName.EndsWith(".png", StringComparison.OrdinalIgnoreCase) ||
                sanitizedName.EndsWith(".webp", StringComparison.OrdinalIgnoreCase))
            {
                return Path.Combine(_sourceRoot, sanitizedName);
            }

            // Si no tiene extensión, priorizar .jpg y hacer fallback a .png
            var jpgPath = Path.Combine(_sourceRoot, $"{sanitizedName}.jpg");
            if (File.Exists(jpgPath))
            {
                return jpgPath;
            }

            var pngPath = Path.Combine(_sourceRoot, $"{sanitizedName}.png");
            if (File.Exists(pngPath))
            {
                return pngPath;
            }

            return jpgPath;
        }

        private string FindSourceRoot()
        {
            var dir = new DirectoryInfo(AppContext.BaseDirectory);
            while (dir != null)
            {
                // check if the current directory contains the sibling "diitra_infrastructure" subfolder
                var infraPath = Path.Combine(dir.FullName, "diitra_infrastructure");
                if (Directory.Exists(infraPath))
                {
                    var targetPath = Path.Combine(infraPath, ImagesRelativePath);
                    if (Directory.Exists(targetPath))
                    {
                        return targetPath;
                    }
                }

                // or if we are already inside "diitra_infrastructure"
                if (dir.Name.Equals("diitra_infrastructure", StringComparison.OrdinalIgnoreCase))
                {
                    var targetPath = Path.Combine(dir.FullName, ImagesRelativePath);
                    if (Directory.Exists(targetPath))
                    {
                        return targetPath;
                    }
                }

                dir = dir.Parent;
            }

            return Path.Combine(AppContext.BaseDirectory, ImagesRelativePath);
        }
    }
}
