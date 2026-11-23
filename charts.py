"""Display-only charts over archived values; no fitting or strategy simulation."""
import pandas as pd
import plotly.graph_objects as go
import textwrap,html
from lab_data import BOOKS,FEATURES,display_return

TEAL='#41D6C3';BLUE='#64A8FF';RED='#FF8C94';MUTED='#AFC0D4'
COLORS=[BLUE,TEAL,'#EABF70','#BBACF6','#F49BA4','#D5DEE9','#9BABB9','#85B9A8']
def finish(fig,title,ytitle,height=390):
    # Separate title, wrapped native controls, data and legend into distinct
    # bands. Keep every trace and native interaction; never resample here.
    legend_rows=sum(bool(trace.name) and trace.showlegend is not False for trace in fig.data)
    wrapped='<br>'.join(html.escape(line) for line in textwrap.wrap(title,30,break_long_words=False,break_on_hyphens=False))
    fig.update_layout(title={'text':wrapped,'font':{'size':17},'x':0,'xref':'container',
                            'xanchor':'left','y':.97,'yanchor':'top','pad':{'l':12,'t':8}},
       height=height+160+26*legend_rows,
       paper_bgcolor='rgba(0,0,0,0)',plot_bgcolor='rgba(0,0,0,0)',font={'color':'#E8EFF8','family':'"Source Sans", sans-serif','size':13},
       margin={'l':20,'r':20,'t':160,'b':80+26*legend_rows},
       legend={'orientation':'v','y':-.22,'yanchor':'top','x':.02,'xref':'container','xanchor':'left','font':{'size':13}},
       showlegend=legend_rows>0,hovermode='x unified',yaxis_title=ytitle,xaxis_title=None,
       meta={'presentation_title':title,'presentation_only':True})
    fig.update_xaxes(showgrid=False,zeroline=False,automargin=True)
    fig.update_yaxes(gridcolor='#24354B',zerolinecolor='#64768C',automargin=True)
    return fig
def prediction_line(df,unit,selected=None):
    fig=go.Figure()
    for col,label,color in [('actual_gross_log_return','Aktual',TEAL),('forecast_gross_log_return','Prediksi Ridge',BLUE)]:
        vals=[display_return(v,unit) for v in df[col]]
        fig.add_trace(go.Scatter(x=df.date,y=vals,name=label,mode='lines+markers',line={'color':color,'width':2},marker={'size':4},connectgaps=False,hovertemplate='%{x|%d %b %Y}<br>%{y:.3f}%<extra>'+label+'</extra>'))
    fig.add_hline(y=0,line_width=1,line_color='#71849A')
    if selected is not None:fig.add_vline(x=int(pd.Timestamp(selected).timestamp()*1000),line_color=MUTED,line_dash='dot',line_width=1)
    return finish(fig,'Prediksi dan hasil aktual · horizon 7 hari',unit+' (%)')
def scatter(df,unit):
    a=df.dropna(subset=['forecast_gross_log_return','actual_gross_log_return'])
    x=[display_return(v,unit) for v in a.forecast_gross_log_return]
    y=[display_return(v,unit) for v in a.actual_gross_log_return]
    fig=go.Figure(go.Scatter(x=x,y=y,mode='markers',name='Forecast arsip',marker={'color':BLUE,'size':8,'opacity':.8},
        text=a.signal_UTC,hovertemplate='%{text}<br>Prediksi %{x:.3f}%<br>Aktual %{y:.3f}%<extra></extra>'))
    if x:
        lo=min(x+y);hi=max(x+y)
        fig.add_trace(go.Scatter(x=[lo,hi],y=[lo,hi],mode='lines',name='Garis ideal y = x',line={'color':MUTED,'dash':'dash'}))
    fig=finish(fig,'Apakah prediksi sesuai kenyataan?',unit+' aktual (%)')
    fig.update_layout(hovermode='closest',xaxis_title=unit+' prediksi (%)')
    return fig
def contributions(row):
    columns=[f+'_stored_linear_contribution' for f in FEATURES]
    vals=[row.get(c,float('nan'))*100 for c in columns]
    fig=go.Figure(go.Bar(x=vals,y=list(FEATURES),orientation='h',marker_color=[BLUE if pd.notna(v) and v>=0 else RED for v in vals],hovertemplate='%{y}<br>%{x:.4f} pp log<extra></extra>'))
    return finish(fig,'Kontribusi linear yang diarsipkan','Kontribusi (pp log)',290)
def equity_curves(frames,resolution='Harian',mode='Equity'):
    fig=go.Figure()
    for i,(book,frame) in enumerate(frames.items()):
        df=frame.set_index('date')
        if mode=='Drawdown':
            # Visualization of archived marks only; official KPI remains archived hourly DD.
            y=(df.equity/df.equity.cummax()-1)*100
            df=df.assign(drawdown=y);column='drawdown'
        else:column='equity'
        if resolution=='Harian':
            daily=df.resample('1D').last().dropna(subset=[column])
            df=pd.concat([df.iloc[[0]],daily,df.iloc[[-1]]]).sort_index()
            df=df[~df.index.duplicated(keep='last')]
        fig.add_trace(go.Scatter(x=df.index,y=df[column],name=BOOKS[book],mode='lines',line={'width':2.6 if book=='primary' else 1.6,'color':COLORS[list(BOOKS).index(book)]},connectgaps=False))
    return finish(fig,'Equity dari mark arsip' if mode=='Equity' else 'Drawdown dari mark arsip','USDT' if mode=='Equity' else 'Drawdown (%)',440)
def paired_v5(v4,v5):
    fig=go.Figure(go.Bar(x=['V4 · regime baseline','V5 · FOMC overlay'],y=[v4*100,v5*100],marker_color=[TEAL,BLUE],text=[f'{v4*100:.2f}%',f'{v5*100:.2f}%'],textposition='outside'))
    return finish(fig,'V5 dan kontrol V4 · periode serta biaya sama','Cumulative net return (%)',330)
