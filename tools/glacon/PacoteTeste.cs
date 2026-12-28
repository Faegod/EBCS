#if GLACON_TESTE && GLACON_UNICO
using System;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Reflection;
using System.Security.Cryptography;
using System.Collections.Generic;
using System.Web.Script.Serialization;

static class PacoteTeste {
    static readonly string local=Environment.GetEnvironmentVariable("LOCALAPPDATA") ??
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
    static readonly string raiz=Path.Combine(local,"EBCS-Glacon-Teste");
    public static readonly string App=Path.Combine(raiz,"app");
    const string banco=@"dados\ebcs.sqlite.original.sqlite";

    static string Hash(string arquivo) {
        using(var sha=SHA256.Create())
        using(var entrada=File.OpenRead(arquivo))
            return BitConverter.ToString(sha.ComputeHash(entrada)).Replace("-","").ToLowerInvariant();
    }

    static void Instalar(ZipArchiveEntry item,string destino,string hash,bool inicial) {
        if(item==null) throw new InvalidDataException();
        if(File.Exists(destino) && (inicial || Hash(destino)==hash)) return;
        Directory.CreateDirectory(Path.GetDirectoryName(destino));
        string temp=destino+"."+Guid.NewGuid().ToString("N")+".tmp";
        try {
            using(var entrada=item.Open())
            using(var saida=new FileStream(temp,FileMode.CreateNew,FileAccess.Write))
                entrada.CopyTo(saida);
            if(Hash(temp)!=hash) throw new InvalidDataException();
            if(!inicial && File.Exists(destino)) File.Replace(temp,destino,null);
            else File.Move(temp,destino);
        } finally {
            if(File.Exists(temp)) File.Delete(temp);
        }
    }

    public static void Preparar() {
        if(!Path.IsPathRooted(local)) throw new DirectoryNotFoundException();
        using(var pacote=Assembly.GetExecutingAssembly().GetManifestResourceStream("Glacon.zip")) {
            if(pacote==null) throw new InvalidDataException();
            using(var zip=new ZipArchive(pacote,ZipArchiveMode.Read)) {
                var lista=zip.Entries.FirstOrDefault(e=>e.FullName.EndsWith("/arquivos.json",StringComparison.Ordinal));
                if(lista==null) throw new InvalidDataException();
                string prefixo=lista.FullName.Substring(0,lista.FullName.LastIndexOf('/')+1);
                Dictionary<string,string> arquivos;
                using(var leitor=new StreamReader(lista.Open()))
                    arquivos=new JavaScriptSerializer().Deserialize<Dictionary<string,string>>(leitor.ReadToEnd());
                if(!arquivos.ContainsKey(banco) || !arquivos.ContainsKey(@"app\bin\node.exe"))
                    throw new InvalidDataException();
                foreach(var par in arquivos) {
                    if(!par.Key.StartsWith(@"app\",StringComparison.Ordinal) || par.Key==@"app\EBCS Glacon Teste.exe") continue;
                    string destino=Path.GetFullPath(Path.Combine(raiz,par.Key));
                    if(!destino.StartsWith(App+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))
                        throw new InvalidDataException();
                    Instalar(zip.GetEntry(prefixo+par.Key.Replace('\\','/')),destino,par.Value,false);
                }
                // Com PIN existente, um banco ausente deve ser recuperado pelo menu Backups.
                if(!File.Exists(Path.Combine(raiz,@"dados\pin.json")))
                    Instalar(zip.GetEntry(prefixo+banco.Replace('\\','/')),Path.Combine(raiz,banco),arquivos[banco],true);
            }
        }
    }
}
#endif
