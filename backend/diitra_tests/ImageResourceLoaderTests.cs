using Diitra.Infrastructure.Common.Documents.Engine;
using Microsoft.Extensions.FileProviders;
using Microsoft.Extensions.Hosting;
using Xunit;

namespace diitra_tests
{
    public class ImageResourceLoaderTests
    {
        private sealed class FakeHostEnvironment : IHostEnvironment
        {
            public string EnvironmentName { get; set; } = Environments.Development;
            public string ApplicationName { get; set; } = "diitra_tests";
            public string ContentRootPath { get; set; } = AppContext.BaseDirectory;
            public IFileProvider ContentRootFileProvider { get; set; } = new NullFileProvider();
        }

        [Theory]
        [InlineData("fondo_hojas_investigacion.jpg", "image/jpeg")]
        [InlineData("portada_proyecto.jpg", "image/jpeg")]
        [InlineData("portada_innovacion.png", "image/png")]
        [InlineData("portada_innovacion", "image/png")]
        [InlineData("fondo_hojas_investigacion", "image/jpeg")]
        [InlineData("logo_istpet_negro.png", "image/png")]
        [InlineData("logo_istpet_blanco.png", "image/png")]
        [InlineData("logo_negro.png", "image/png")]
        public async Task LoadRawAndImageData_LoadsAllUnifiedRepoImages(string imageName, string expectedMime)
        {
            var loader = new ImageResourceLoader(new FakeHostEnvironment());

            var raw = await loader.LoadRawAsync(imageName);
            var base64 = await loader.LoadAsBase64Async(imageName);
            var imageData = await loader.LoadAsImageDataAsync(imageName);

            Assert.NotNull(raw);
            Assert.NotEmpty(raw!.Value.Bytes);
            Assert.Equal(expectedMime, raw.Value.ContentType);
            Assert.False(string.IsNullOrWhiteSpace(base64));
            Assert.NotNull(imageData);
        }

        [Fact]
        public async Task LoadAsBase64_SanitizesPathTraversal()
        {
            var loader = new ImageResourceLoader(new FakeHostEnvironment());

            var result = await loader.LoadAsBase64Async("../../appsettings.json");

            Assert.Null(result);
        }
    }
}
