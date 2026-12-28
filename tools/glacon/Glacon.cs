using System;
using System.IO;
using System.ComponentModel;
using System.Drawing;
using System.Text;
using System.Diagnostics;
using System.Windows.Forms;
using System.Threading.Tasks;
using System.Security.Cryptography;
using System.Web.Script.Serialization;
using Reply=System.Collections.Generic.Dictionary<string,object>;

class Glacon : Form {
#if GLACON_UNICO
    static readonly string app=PacoteTeste.App;
    const string recover="Abra novamente o aplicativo. Se o erro persistir, baixe outra cópia do executável de teste.";
#else
    static readonly string app=AppDomain.CurrentDomain.BaseDirectory;
    const string recover="Extraia o ZIP inteiro e abra o programa dentro da pasta app. Mantenha os arquivos juntos.";
#endif
    static readonly string root=Path.GetFullPath(Path.Combine(app,".."));
    static readonly string vault=Path.Combine(root,"dados","chaves.dpapi");
    static readonly string folder=Path.Combine(root,"backups");
    static readonly UTF8Encoding utf=new UTF8Encoding(false);
    static readonly Color gold=Color.FromArgb(247,195,100), gray=Color.FromArgb(173,189,200),
        surface=Color.FromArgb(30,34,38);
    readonly JavaScriptSerializer json=new JavaScriptSerializer();
    readonly Panel[] pages=new Panel[4];
    readonly Button[] menu=new Button[4];
    readonly Timer timer=new Timer{Interval=5000};
    readonly Timer copies=new Timer{Interval=1800000};
    readonly Process child=new Process();
    readonly TaskCompletionSource<bool> errorsRead=new TaskCompletionSource<bool>();
    bool waiting,closing,loaded,disconnected;
    volatile string serviceError;
    Label network,current,publication,backups,link,info,note;
    Button dashboard,audience,enable,restore,setup;
    TextBox steam,github,supabase,pin,repeat,old,verify;
    ComboBox host,provider;
    string[] keys={"","",""};
#if GLACON_TESTE
    const string title="EBCS Glacon Teste";
    const string instance=@"Local\EBCS.Glacon.Desktop.Teste";
    const string url="http://127.0.0.1:18770/EBCS/";
    static readonly bool testing=true;
#else
    const string title="EBCS Glacon";
    const string instance=@"Local\EBCS.Glacon.Desktop";
    const string url="http://127.0.0.1:8770/EBCS/";
    static readonly bool testing=false;
#endif
    string SteamKey {get{return testing?"":keys[0];}}

    static ProcessStartInfo Node(string path,string args) {
        var start=new ProcessStartInfo(Path.Combine(path,"bin","node.exe"),args) {
            WorkingDirectory=path,UseShellExecute=false,CreateNoWindow=true,
            RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true,
            StandardOutputEncoding=utf,StandardErrorEncoding=utf
        };
        foreach(var key in new[]{"NODE_OPTIONS","GH_TOKEN","GITHUB_TOKEN","STEAM_WEB_API_KEY","EBCS_DRAFT_PIN"})
            start.EnvironmentVariables.Remove(key);
        if(testing) start.EnvironmentVariables["EBCS_GLACON_TESTE"]="1";
        return start;
    }
    Label Caption(Control parent,string text,int x,int y,int w,int h,int size=10,bool muted=false) {
        var l=new Label {Text=text,ForeColor=muted?gray:Color.WhiteSmoke,UseMnemonic=false,
            Font=new Font("Segoe UI",size),AutoEllipsis=true};
        l.SetBounds(x,y,w,h);
        parent.Controls.Add(l);
        return l;
    }
    Button AddButton(Control parent,string text,int x,int y,int width,EventHandler click,bool main=false) {
        var b=new Button {Text=text,FlatStyle=FlatStyle.Flat,Cursor=Cursors.Hand,
            BackColor=main?gold:surface,ForeColor=main?BackColor:Color.WhiteSmoke};
        b.FlatAppearance.BorderSize=0;
        b.SetBounds(x,y,width,40);
        b.Click+=click;
        parent.Controls.Add(b);
        return b;
    }
    TextBox Field(Control parent,string label,int y,int x=0,int w=496,int len=250) {
        Caption(parent,label,x,y,w,24,10,true);
        var field=new TextBox {AccessibleName=label,MaxLength=len,UseSystemPasswordChar=true,
            BackColor=surface,ForeColor=Color.WhiteSmoke,Font=new Font("Segoe UI",12),BorderStyle=BorderStyle.FixedSingle};
        field.SetBounds(x,y+24,w,32);
        parent.Controls.Add(field);
        return field;
    }
    ComboBox Choice(Control parent,string label,int y) {
        Caption(parent,label,0,y,496,24,10,true);
        var field=new ComboBox {AccessibleName=label,DropDownStyle=ComboBoxStyle.DropDownList,
            FlatStyle=FlatStyle.Flat,BackColor=surface,ForeColor=Color.WhiteSmoke};
        field.SetBounds(0,y+24,496,32);
        parent.Controls.Add(field);
        return field;
    }
    void Page(int index) {
        for(int i=0;i<4;i++) {
            pages[i].Visible=index==i;
            menu[i].ForeColor=index==i?gold:Color.WhiteSmoke;
            menu[i].BackColor=index==i?surface:menu[i].Parent.BackColor;
        }
        info.Text="";
    }
    void Open(string address) {
        try {
            if(address.StartsWith(url)) {
                foreach(var baseDir in new[]{Environment.SpecialFolder.ProgramFilesX86,Environment.SpecialFolder.ProgramFiles}) {
                    var edge=Path.Combine(Environment.GetFolderPath(baseDir),"Microsoft","Edge","Application","msedge.exe");
                    if(File.Exists(edge)) {
                        Process.Start(new ProcessStartInfo(edge,"--app="+address){UseShellExecute=false});
                        return;
                    }
                }
            }
            Process.Start(new ProcessStartInfo(address){UseShellExecute=true});
        }
        catch {Alert("Abra manualmente "+address);}
    }
    void Alert(string text) {MessageBox.Show(this,text,Text,MessageBoxButtons.OK,MessageBoxIcon.Warning);}
    bool Confirm(string text) {
        return MessageBox.Show(this,text,Text,MessageBoxButtons.YesNo,MessageBoxIcon.Question,
            MessageBoxDefaultButton.Button2)==DialogResult.Yes;
    }

    Glacon(bool backup) {
        Text=title;
        StartPosition=FormStartPosition.CenterScreen;
        BackColor=Color.FromArgb(14,16,18);
        Font=new Font("Segoe UI",10);
        ClientSize=new Size(800,568);
        FormBorderStyle=FormBorderStyle.FixedSingle;
        MaximizeBox=false;
        AutoScroll=true;
        var rail=new Panel {BackColor=Color.FromArgb(21,24,27)};
        rail.SetBounds(0,0,232,568);
        Controls.Add(rail);
        Caption(rail,"EBCS",24,28,180,48,24);
        Caption(rail,"Glacon   /   Brasília",28,80,184,32,10,true);
        if(testing) Caption(rail,"Teste local",28,108,184,28,11).ForeColor=gold;
        var labels=new [] {"Operação",testing?"PIN de teste":"Rede e PIN",testing?"Chaves locais":"Chaves e publicação","Backups"};
        for(int n=0;n<4;n++) {
            int i=n;
            menu[i]=AddButton(rail,"   "+labels[i],12,144+48*i,208,delegate{Page(i);});
            menu[i].TextAlign=ContentAlignment.MiddleLeft;
            pages[i]=new Panel();
            pages[i].SetBounds(268,28,508,492);
            Controls.Add(pages[i]);
            Caption(pages[i],labels[i],0,0,496,52,20);
        }
        rail.Paint+=(s,e)=>{
            var g=e.Graphics;
            g.SmoothingMode=System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
            using(var ink=new SolidBrush(rail.BackColor))
            using(var sun=new SolidBrush(Color.FromArgb(191,167,110))) {
                g.FillEllipse(sun,52,388,128,128);
                g.FillRectangle(ink,104,404,10,80);
                g.FillRectangle(ink,120,404,10,80);
                g.FillRectangle(ink,112,432,10,4);
                g.FillPie(ink,56,460,44,32,180,180);
                g.FillPie(ink,136,436,36,40,0,180);
                g.FillRectangle(ink,40,476,160,64);
                g.FillRectangle(sun,32,476,168,1);
            }
        };
        info=Caption(this,"",268,524,508,40,10,true);
        var p=pages[0];
        current=Caption(p,"Iniciando o serviço local…",0,64,496,64,13);
        dashboard=AddButton(p,"Abrir painel da organização",0,136,248,delegate{Open(url+"draft-admin.html");},true);
        audience=AddButton(p,"Página dos jogadores",260,136,228,delegate{Open(url+"draft.html");});
        dashboard.Enabled=audience.Enabled=false;
        network=Caption(p,"",0,224,496,36,12);
        link=Caption(p,"",0,260,496,48,10,true);
        publication=Caption(p,"",0,320,496,52);
        Caption(p,testing?"Os dados e backups desta versão ficam na pasta de teste. Mantenha a janela aberta para usar o painel.":
            "Minimize esta janela durante as partidas. O receptor continua ativo e o painel pode ser reaberto a qualquer momento.",0,388,496,72,10,true);
        p=pages[1];
        if(testing) {
            Caption(p,"Somente neste computador",0,64,496,36,13);
            Caption(p,"O painel usa a porta 18770 e fica isolado das arenas e da publicação do campeonato.",0,108,496,64,10,true);
        } else {
            host=Choice(p,"IPv4 do computador na rede das arenas",60);
            Caption(p,"A rede privada libera o placar na porta 8771 e os logs na 8772. Se mudar o endereço, atualize os CFGs em Servidores.",0,128,496,64,10,true);
        }
        old=Field(p,"PIN atual",200,0,144,4);
        pin=Field(p,"Novo PIN",200,168,144,4);
        repeat=Field(p,"Confirme",200,336,144,4);
        note=Caption(p,"",0,280,496,80,10,true);
        setup=AddButton(p,"Salvar e iniciar",0,376,208,SaveSettings,true);
        p=pages[2];
        steam=Field(p,"Steam Web API",52);
        github=Field(p,"Token refinado do GitHub",112);
        supabase=Field(p,"Código de publicação do Supabase",172);
        AddButton(p,"Salvar chaves",0,240,160,SaveKeys,true);
        Caption(p,"Protegidas pela conta do Windows. Apague um campo e salve para remover a chave.",176,236,320,72,9,true);
        if(testing) {
            Caption(p,"Use valores fictícios para testar o armazenamento. As chaves ficam apenas neste computador e a publicação está bloqueada.",0,320,496,88,10,true);
        } else {
            provider=Choice(p,"Publicação desta sessão",320);
            provider.Items.AddRange(new string[]{"Desligada","GitHub","Supabase"});
            provider.SelectedIndex=0;
            enable=AddButton(p,"Aplicar publicação",0,388,208,Publish);
            Caption(p,"Ao reabrir, o programa sempre inicia em modo local.",0,444,496,48,10,true);
        }
        p=pages[3];
        Caption(p,"O programa guarda as 12 últimas cópias automáticas. Cria uma ao iniciar e outra a cada 30 minutos.",0,56,496,64,10,true);
        AddButton(p,"Salvar cópia",0,128,184,Backup,true);
        AddButton(p,"Abrir pasta de backups",196,128,248,delegate{Open(folder);});
        backups=Caption(p,"",0,184,496,56,9,true);
        Caption(p,"Restaurar dados",0,256,496,36,14);
        Caption(p,"Substitui competições, jogadores, arenas e logs. O PIN, a rede e as chaves deste PC ficam como estão.",0,300,496,64,10,true);
        verify=Field(p,"PIN atual",376,0,144,4);
        restore=AddButton(p,"Carregar backup",164,392,216,Restore);
        Page(backup?3:0);
        Shown+=Start;
        FormClosing+=Quit;
        timer.Tick+=async delegate{if(!waiting) await Send(new {action="status"});};
        copies.Tick+=async delegate{if(!waiting) await Send(new {action="auto"});};
    }

    static string Failure(Exception error,string step) {
        var win=error as Win32Exception;
        int code=win==null?0:win.NativeErrorCode;
        string prefix="Falha ao "+step+". ";
        if(error is UnauthorizedAccessException || error is System.Security.SecurityException ||
            code==5 || code==225 || code==740 || code==1260)
            return prefix+"O Windows bloqueou o acesso. Confira as permissões da sua conta e o histórico de proteção do Windows.";
        if(code==193 || code==216)
            return prefix+"Confira se o Windows é de 64 bits. "+recover;
        if(error is FileNotFoundException || error is DirectoryNotFoundException || code==2 || code==3)
            return prefix+"Arquivo ou pasta ausente. "+recover;
        if(error is InvalidDataException) return prefix+"O pacote está incompleto ou danificado. "+recover;
        if(win!=null) return prefix+"Erro do Windows "+code+". Confira se o sistema permite executar o serviço local.";
        if(error is IOException) return prefix+"Confira o espaço em disco e feche outros programas que estejam usando os arquivos da Glacon.";
        return prefix+recover;
    }

    // Classifique apenas códigos conhecidos. A saída de erro pode conter caminhos e dados privados.
    void ServiceError(object sender,DataReceivedEventArgs e) {
        if(e.Data==null) {errorsRead.TrySetResult(true);return;}
        if(e.Data.Contains("MODULE_NOT_FOUND") || e.Data.Contains("ERR_UNKNOWN_BUILTIN_MODULE"))
            serviceError="Um componente do serviço está ausente ou incompatível. "+recover;
        else if(e.Data.Contains("EACCES") || e.Data.Contains("EPERM"))
            serviceError="Acesso negado. Confira as permissões da pasta da Glacon.";
    }

    async void Start(object sender,EventArgs args) {
        string step="verificar o programa";
        try {
            foreach(var name in new[]{@"bin\node.exe","desktop.cjs","iniciar.cjs","backup.cjs","restaurar.cjs",
                    @"live\server.cjs","draft-admin.html","draft.html"}) {
                step="ler "+name;
                using(var file=File.OpenRead(Path.Combine(app,name)))
                    if(file.Length==0) throw new InvalidDataException();
            }
            step="criar a pasta de backups";
            Directory.CreateDirectory(folder);
            if(File.Exists(vault)) {
                try {
                    keys=json.Deserialize<string[]>(utf.GetString(ProtectedData.Unprotect(
                        File.ReadAllBytes(vault),null,DataProtectionScope.CurrentUser)));
                    steam.Text=keys[0];github.Text=keys[1];supabase.Text=keys[2];
                } catch {keys=new [] {"","",""};Alert("Esta conta do Windows não conseguiu abrir as chaves. Informe-as novamente.");}
            }
            step=@"iniciar o serviço local com bin\node.exe";
            child.StartInfo=Node(app,"desktop.cjs");
            child.ErrorDataReceived+=ServiceError;
            child.Start();
            child.BeginErrorReadLine();
            if(!await Send(new {action="open",steam=SteamKey}) && !disconnected) await Send(new {action="status"});
            if(disconnected) {closing=true;Close();return;}
            timer.Start();
            copies.Start();
        } catch(Exception error) {
            current.Text="Serviço indisponível";
            Alert(Failure(error,step));
            closing=true;
            Close();
        }
    }

    async Task<bool> Send(object data) {
        if(waiting || disconnected) return false;
        waiting=true;
        try {
            byte[] line=utf.GetBytes(json.Serialize(data)+"\n");
            await child.StandardInput.BaseStream.WriteAsync(line,0,line.Length);
            await child.StandardInput.BaseStream.FlushAsync();
            string raw=await child.StandardOutput.ReadLineAsync();
            if(raw==null) throw new IOException();
            var state=json.Deserialize<Reply>(raw);
            if(state.ContainsKey("error")) {Alert((string)state["error"]);return false;}
            if(state.ContainsKey("exit")) return true;
            bool ready=(bool)state["ready"], configured=(bool)state["configured"];
            current.Text=(string)state["event"];
            network.Text=(string)state["network"];
            network.ForeColor=ready?gold:gray;
            link.Text=(string)state["address"];
            publication.Text=(string)state["publishing"];
            backups.Text=(string)state["backup"];
            dashboard.Enabled=audience.Enabled=ready;
            if(!testing) enable.Enabled=ready;
            restore.Enabled=configured;
            old.Enabled=configured;
            setup.Text=configured?"Salvar e reiniciar":"Salvar e iniciar";
            if(testing) note.Text=configured?"Informe o PIN atual e confirme o novo PIN de teste. Salvar reinicia o painel local.":
                "Crie e confirme um PIN de quatro números para o ambiente de teste.";
            else note.Text=configured?"Informe o PIN atual. Para mantê-lo, deixe os dois campos seguintes vazios. Salvar reinicia o painel e desliga a publicação.":
                "Crie e confirme um PIN de quatro números. A rede será lembrada nas próximas aberturas.";
            if(!testing && !host.DroppedDown && !host.Focused) {
                string choice=loaded?(string)host.SelectedItem:(string)state["host"];
                host.Items.Clear();
                host.Items.Add("Somente neste computador");
                foreach(string ip in (System.Collections.IEnumerable)state["networks"]) host.Items.Add(ip);
                host.SelectedIndex=Math.Max(0,host.Items.IndexOf(choice??""));
            }
            if(!loaded) {
                loaded=true;
                if(!ready) Page(configured?3:1);
            }
            return true;
        } catch {
            disconnected=true;
            timer.Stop();copies.Stop();
            dashboard.Enabled=audience.Enabled=false;
            current.Text="Serviço interrompido";
        } finally {if(!disconnected) waiting=false;}
        await Task.WhenAny(errorsRead.Task,Task.Delay(500));
        string reason=child.HasExited?"O serviço local foi encerrado com código "+child.ExitCode+". ":
            "O serviço local parou de responder. ";
        Alert(reason+(serviceError??recover));
        waiting=false;
        return false;
    }
    async void SaveSettings(object sender, EventArgs e) {
        if(pin.Text!=repeat.Text) {Alert("Os PINs não conferem.");return;}
        if(await Send(new {action="save",host=!testing && host.SelectedIndex>0?(string)host.SelectedItem:"",pin=pin.Text,current=old.Text,steam=SteamKey})) {
            old.Clear();pin.Clear();repeat.Clear();
            if(!testing) provider.SelectedIndex=0;
            Page(0);
            info.Text=testing?"PIN de teste salvo. Entre no painel com o PIN.":"Rede e PIN salvos. Entre no painel com o PIN.";
        }
    }
    async void SaveKeys(object sender,EventArgs e) {
        if(waiting) return;
        var next=new [] {steam.Text.Trim(),github.Text.Trim(),supabase.Text.Trim()};
        string temp=vault+".tmp";
        try {
            File.WriteAllBytes(temp,ProtectedData.Protect(utf.GetBytes(json.Serialize(next)),null,DataProtectionScope.CurrentUser));
            if(File.Exists(vault)) File.Replace(temp,vault,null); else File.Move(temp,vault);
            keys=next;
            if(await Send(new {action="keys",steam=SteamKey})) {
                if(!testing) provider.SelectedIndex=0;
                info.Text=testing?"Chaves de teste salvas neste PC.":"Chaves salvas neste PC. Publicação desligada.";
            }
        } catch {Alert("Não foi possível salvar as chaves nesta conta.");}
    }
    async void Publish(object sender,EventArgs e) {
        if(testing) return;
        int i=provider.SelectedIndex;
        if(i>0 && keys[i]=="") {Alert("Salve primeiro a chave do serviço.");return;}
        if(i>0 && !Confirm("Enviar o placar e os perfis públicos para "+provider.Text+" nesta sessão?")) return;
        if(await Send(new {action="publish",provider=i==0?"":provider.Text,key=i==0?"":keys[i]})) Page(0);
    }
    async void Backup(object sender, EventArgs e) {
        using(var file=new SaveFileDialog {Filter="Banco da Glacon|*.sqlite",InitialDirectory=folder,
            FileName=(testing?"Glacon-Teste-":"Glacon-")+DateTime.Now.ToString("yyyy-MM-dd-HHmmss")+".sqlite"}) {
            if(file.ShowDialog()!=DialogResult.OK) return;
            if(File.Exists(file.FileName)) {Alert("Escolha um nome novo para conservar a cópia existente.");return;}
            info.Text="Verificando a cópia…";
            info.Text=await Send(new {action="backup",file=file.FileName})?"Cópia criada e conferida.":"Cópia não concluída.";
        }
    }
    async void Restore(object sender, EventArgs e) {
        using(var file=new OpenFileDialog {Filter="Banco da Glacon|*.sqlite",InitialDirectory=folder}) {
            if(file.ShowDialog()!=DialogResult.OK || !Confirm("Restaurar "+file.SafeFileName+"? O banco atual ficará na pasta de backups. O painel será reiniciado."))return;
            info.Text="Restaurando…";
            if(await Send(new {action="restore",file=file.FileName,current=verify.Text})) {
                info.Text=testing?"Dados de teste restaurados. Reabra o painel local.":"Dados restaurados. Entre no painel e recarregue as páginas abertas nos celulares.";
                if(!testing) provider.SelectedIndex=0;
            } else info.Text="Restauração não concluída.";
            verify.Clear();
        }
    }
    async void Quit(object sender, FormClosingEventArgs e) {
        if(closing) return;
        e.Cancel=true;
        if(waiting || !Confirm(testing?"Encerrar o painel de teste local?":"Encerrar o receptor de partidas? Para continuar recebendo os logs, minimize a janela."))return;
        timer.Stop();copies.Stop();
        if(!child.HasExited) await Send(new {action="exit"});
        closing=true;
        BeginInvoke(new Action(Close));
    }
    static void Install() {
        var start=Node(Path.Combine(app,"app"),"instalar.cjs");
        start.WorkingDirectory=app;
        using(var p=Process.Start(start)) {
            p.StandardInput.Close();
            string err=p.StandardError.ReadToEnd();
            p.WaitForExit();
            if(p.ExitCode!=0) {MessageBox.Show(err,"Falha ao instalar");return;}
        }
        MessageBox.Show("Instalação concluída. Abra EBCS Glacon na área de trabalho.","EBCS Glacon");
    }
    [STAThread] static void Main(string[] args) {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        bool first;
        using(var mutex=new System.Threading.Mutex(true,instance,out first)) {
            if(!first) {MessageBox.Show("O programa já está aberto. Use a janela "+title+".",title);return;}
#if GLACON_UNICO
            try {PacoteTeste.Preparar();}
            catch(Exception error) {
                MessageBox.Show(Failure(error,"preparar o aplicativo de teste"),title,MessageBoxButtons.OK,MessageBoxIcon.Warning);
                return;
            }
#endif
            if(!testing && File.Exists(Path.Combine(app,"instalar.cjs"))) {
                try {Install();} catch {MessageBox.Show("Extraia a pasta completa antes de instalar.","EBCS Glacon");}
            } else Application.Run(new Glacon(args.Length>0 && args[0]=="--backup"));
        }
    }
}
