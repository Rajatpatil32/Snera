import React from 'react';
import {render,fireEvent,screen} from '@testing-library/react';
import API from '../../utils/api';
import Outreach from './Outreach';
jest.mock('../../utils/api',()=>({get:jest.fn(),post:jest.fn()}));
test('draft needs explicit consent and approval before handoff, editing revokes link',async()=>{
 API.get.mockResolvedValue({data:{rows:[{name:'Test team',source:'Manual',stage:'New',interest:'team shirts',email:'a@example.org',version:1,_id:'123'}],products:[{name:'Team shirts',price:400,slug:'team'}]}});
 API.post.mockResolvedValue({data:{version:2,channel:'email',email:'a@example.org',draft:'hello'}});
 render(<Outreach/>);
 fireEvent.click(await screen.findByText(/Test team/));
 expect(screen.getByLabelText('Message draft').value).toContain('/product/team');
 expect(screen.getByText('Approve draft')).toBeDisabled();
 fireEvent.click(screen.getByRole('checkbox'));
 fireEvent.click(screen.getByText('Approve draft'));
 expect(await screen.findByText(/Open email/)).toHaveAttribute('href','mailto:a@example.org?subject=SNERA&body=hello');
 fireEvent.change(screen.getByLabelText('Message draft'),{target:{value:'Changed'}});
 expect(screen.queryByText(/Open email/)).toBeNull();
});
