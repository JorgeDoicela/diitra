using System;
using System.Collections.Generic;

namespace diitra_infrastructure.data.models;

public partial class InvOds
{
    public int IdOds { get; set; }
    public string Eje { get; set; } = null!;
    public int NumeroOds { get; set; }
    public string Titulo { get; set; } = null!;
}
